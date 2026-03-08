import { Link } from "wouter";
import logoPath from "@assets/LOGO_1772998849101.png";

export function Header() {
  return (
    <header className="bg-card border-b border-border shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link 
          href="/" 
          className="flex items-center gap-3 hover:opacity-90 transition-opacity group"
        >
          <img 
            src={logoPath} 
            alt="المركز المعماري" 
            className="w-10 h-10 rounded-full object-cover"
            data-testid="img-logo"
          />
          <div className="flex flex-col">
            <span className="font-bold text-lg leading-tight text-foreground">
              المركز المعماري
            </span>
            <span className="text-[10px] text-muted-foreground leading-tight">
              الاستشاري حسن عبدالله جاسم
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-sm font-bold text-primary">مخطط السيراميك</span>
          <nav>
            <Link 
              href="/" 
              className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
            >
              مشاريعي
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
