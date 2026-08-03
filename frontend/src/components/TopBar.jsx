import MenuButton from "./MenuButton";
import SearchBar from "./SearchBar";

export default function TopBar({
  placeholder = "Search PCB ID, Lot #, or Defect...",
  onMenu,
}) {
  return (
    <header className="flex justify-between items-center h-16 px-4 md:px-margin-page bg-background">
      <div className="flex items-center gap-3 w-full md:w-auto">
        {onMenu && <MenuButton onClick={onMenu} />}
        <SearchBar placeholder={placeholder} />
      </div>
      <div className="flex items-center gap-3 md:gap-6 shrink-0">
        <div className="hidden lg:flex items-center gap-2 text-primary font-bold">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
          <span className="text-xs tracking-widest uppercase">System Online</span>
        </div>
        <button className="text-on-surface-variant hover:text-primary transition-all">
          <span className="material-symbols-outlined">notifications</span>
        </button>
        <button className="text-on-surface-variant hover:text-primary transition-all">
          <span className="material-symbols-outlined">account_circle</span>
        </button>
      </div>
    </header>
  );
}
