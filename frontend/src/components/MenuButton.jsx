export default function MenuButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="md:hidden text-on-surface-variant hover:text-primary transition-all"
      aria-label="Open navigation menu"
    >
      <span className="material-symbols-outlined">menu</span>
    </button>
  );
}
