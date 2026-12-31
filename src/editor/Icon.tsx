const paths = {
  trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  search: "M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  pencil: "M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4",
  key: "M13 13a5 5 0 1 0-2-2l-8 8v3h4v-3h3v-3z",
  close: "M5 5l14 14M5 19 19 5",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3",
  add: "M12 4v16M4 12h16",
  visual: "M4 4h16v16H4zM8 15v-4m4 4V8m4 7v-2",
  clip: "m21 11-9.2 9.2a5.7 5.7 0 0 1-8-8l9.2-9.2a3.8 3.8 0 0 1 5.4 5.4l-9.2 9.2a1.9 1.9 0 0 1-2.7-2.7l8.5-8.5",
};

export function Icon({ name }: {name: keyof typeof paths}) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}
