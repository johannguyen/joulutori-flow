export function junctionCode(displayId: number) {
  return `J${String(displayId).padStart(2, '0')}`;
}
