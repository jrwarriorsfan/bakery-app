// One line-icon set for the whole app: 24px grid, drawn at one size and stroke.
const ICONS = {
  plus: 'M12 5v14 M5 12h14',
  x: 'M6 6l12 12 M18 6L6 18',
  copy: 'M9 9h10v10H9z M5 15V5h10',
  edit: 'M4 20h4L19 9l-4-4L4 16v4z M13.5 6.5l4 4',
  trash: 'M4 7h16 M10 7V4h4v3 M6 7l1 13h10l1-13',
  cake: 'M4 20h16 M5 20v-6h14v6 M7 14v-4h10v4 M12 10V7 M12 4.5v.01',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4z M12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  notes: 'M6 3h9l3 3v15H6z M9 10h6 M9 14h6 M9 18h3',
  basket: 'M3 10h18l-2 10H5z M8 10l4-6 4 6',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  chevron: 'M6 9l6 6 6-6',
  check: 'M5 12.5l4.5 4.5L19 7',
  pin: 'M9 4h6l-1 6 3 3H7l3-3z M12 13v7',
  star: 'M12 4l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  message: 'M4 5h16v11H9l-5 4z M8 9.5h8 M8 12.5h5',
}
// fill: pass true for a filled shape (a favorited star)
export default function Icon({ name, size = 16, fill = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor"
      strokeWidth={name === 'more' ? 3 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}
