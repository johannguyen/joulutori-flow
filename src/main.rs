//! Loopback HTTP entry point for the browser demo.
//!
//! Request handling and asset delivery live here. Geometry and routing rules
//! live in the library so they can be understood and tested without HTTP.

#![forbid(unsafe_code)]
use joulutori_flow::{demo_mask, route, Kind, Mask};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::Duration;

// Responses share one writer for UTF-8 text and binary map bytes.
fn reply(
    stream: &mut TcpStream,
    status: &str,
    mime: &str,
    body: impl AsRef<[u8]>,
) -> std::io::Result<()> {
    let body = body.as_ref();
    write!(stream, "HTTP/1.1 {status}\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", body.len())?;
    stream.write_all(body)
}

fn handle(stream: &mut TcpStream) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(2)))?;
    stream.set_write_timeout(Some(Duration::from_secs(2)))?;
    let mut reader = BufReader::new(&mut *stream);
    let mut headers = Vec::new();
    for _ in 0..50 {
        let start = headers.len();
        reader.by_ref().take(4097).read_until(b'\n', &mut headers)?;
        if headers.len() == start {
            return Ok(());
        }
        if headers.len() > 4096 {
            return reply(
                stream,
                "413 Payload Too Large",
                "text/plain",
                "Headers too large",
            );
        }
        if &headers[start..] == b"\r\n" {
            break;
        }
    }
    let Ok(text) = std::str::from_utf8(&headers) else {
        return Ok(());
    };
    let mut lines = text.lines();
    let mut request = lines.next().unwrap_or("").split_whitespace();
    let method = request.next().unwrap_or("");
    let path = request.next().unwrap_or("");
    let lengths: Vec<_> = lines
        .filter_map(|s| s.split_once(':'))
        .filter(|(k, _)| k.eq_ignore_ascii_case("content-length"))
        .collect();
    if lengths.len() > 1 {
        return reply(stream, "400 Bad Request", "text/plain", "Duplicate length");
    }
    let size = lengths
        .first()
        .and_then(|(_, v)| v.trim().parse::<usize>().ok())
        .unwrap_or(0);
    if size > 10000 {
        return reply(
            stream,
            "413 Payload Too Large",
            "text/plain",
            "Body too large",
        );
    }
    let mut raw = vec![0; size];
    reader.read_exact(&mut raw)?;
    let input = std::str::from_utf8(&raw).unwrap_or("");
    // The map is embedded at compile time, so it is available offline.
    if (method, path) == ("GET", "/assets/joulutori-2026.webp") {
        return reply(
            stream,
            "200 OK",
            "image/webp",
            include_bytes!("../web/assets/joulutori-2026.webp"),
        );
    }
    // Only the small set of explicit demo routes is served.
    let (status, mime, body) = match (method, path) {
        ("GET", "/") => (
            "200 OK",
            "text/html; charset=utf-8",
            include_str!("../web/index.html").to_owned(),
        ),
        ("GET", "/api/counts") => (
            "200 OK",
            "application/json",
            include_str!("../data/tampere_counts.json").to_owned(),
        ),
        ("GET", "/api/demo/tee") => ("200 OK", "text/plain", demo_mask("tee")),
        ("GET", "/api/demo/cross") => ("200 OK", "text/plain", demo_mask("cross")),
        ("GET", "/api/demo/straight") => ("200 OK", "text/plain", demo_mask("straight")),
        ("POST", "/api/detect") => match Mask::parse(input) {
            Err(e) => ("400 Bad Request", "text/plain; charset=utf-8", e.to_owned()),
            Ok(m) => {
                let body = m.detect().map_or_else(
                    || r#"{"type":"unknown","exits":[]}"#.to_owned(),
                    |j| {
                        let label = match j.kind {
                            Kind::T => "T",
                            Kind::ThreeWay => "three-way",
                            Kind::FourWay => "four-way",
                        };
                        let exits = j
                            .exits
                            .iter()
                            .map(|(x, y)| format!("[{x},{y}]"))
                            .collect::<Vec<_>>()
                            .join(",");
                        format!(
                            r#"{{"type":"{label}","center":[{},{}],"exits":[{exits}]}}"#,
                            j.center.0, j.center.1
                        )
                    },
                );
                ("200 OK", "application/json", body)
            }
        },
        ("POST", "/api/route") => {
            let mut rows = input.lines();
            let counts = rows
                .next()
                .unwrap_or("")
                .split(',')
                .map(str::parse::<u32>)
                .collect::<Result<Vec<_>, _>>();
            let flags = rows
                .next()
                .unwrap_or("")
                .split(',')
                .map(|s| match s {
                    "1" => Ok(true),
                    "0" => Ok(false),
                    _ => Err(()),
                })
                .collect::<Result<Vec<_>, _>>();
            let fresh = rows.next() == Some("fresh");
            let index = counts
                .ok()
                .zip(flags.ok())
                .and_then(|(c, a)| route(&c, &a, fresh));
            (
                "200 OK",
                "application/json",
                format!(
                    r#"{{"route":{}}}"#,
                    index.map_or("null".into(), |i| i.to_string())
                ),
            )
        }
        _ => ("404 Not Found", "text/plain", "Not found".into()),
    };
    reply(stream, status, mime, &body)
}

fn main() -> std::io::Result<()> {
    let port = std::env::var("PORT")
        .ok()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(7878);
    let listener = TcpListener::bind(("127.0.0.1", port))?;
    println!("Joulutori Flow demo: http://{}", listener.local_addr()?);
    for stream in listener.incoming() {
        match stream {
            Ok(mut s) => {
                if let Err(e) = handle(&mut s) {
                    eprintln!("Request ended: {e}");
                }
            }
            Err(e) => eprintln!("Connection ended: {e}"),
        }
    }
    Ok(())
}
