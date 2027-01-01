/** The browser tab's name, with the number waiting in front of it: "(3) Radio · ONUS". */
let name = "";
let waiting = 0;
const write = () => {
  document.title = waiting ? `(${waiting > 99 ? "99+" : waiting}) ${name}` : name;
};
export function setTabTitle(next: string): void {
  name = next;
  write();
}
export function setTabCount(n: number): void {
  if (n === waiting) return;
  waiting = n;
  if (name) write();
}
