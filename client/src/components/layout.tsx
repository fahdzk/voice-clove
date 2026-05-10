import { Link, useLocation } from "wouter";
import { Mic, History, Settings, PlaySquare, Activity, ShieldCheck, Box, HardDrive } from "lucide-react";
import { useHealthCheck } from "@workspace/api-client-react";
import logoUrl from "@assets/logo.png";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const { data: health } = useHealthCheck();

  const navItems = [
    { name: "Studio", path: "/", icon: PlaySquare },
    { name: "Voices", path: "/voices", icon: Mic },
    { name: "History", path: "/history", icon: History },
    { name: "Settings", path: "/settings", icon: Settings },
  ];

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden font-sans">
      {/* Sidebar - 200px fixed */}
      <aside className="w-[200px] flex-shrink-0 border-r border-border bg-card flex flex-col justify-between">
        <div className="p-4">
          <div className="flex flex-col items-start mb-8 gap-2">
            <img src={logoUrl} alt="Voice Clove Logo" className="w-8 h-8 object-contain" />
            <div>
              <h1 className="font-bold text-sm tracking-wider text-foreground">VOICE CLOVE</h1>
              <p className="text-[10px] text-muted-foreground uppercase mt-0.5">Local TTS & Voice Cloning Studio</p>
            </div>
          </div>

          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = location === item.path;
              return (
                <Link key={item.name} href={item.path}>
                  <div
                    className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                    }`}
                  >
                    <item.icon className="w-4 h-4" />
                    {item.name}
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 flex flex-col gap-4">
          <div className="space-y-3">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[#F0883E]"></div>
                  <span className="text-xs font-medium text-foreground">Local Engine</span>
                </div>
                <Link href="/settings">
                  <span className="text-xs text-primary hover:underline cursor-pointer">Setup</span>
                </Link>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground ml-4">
                <Box className="w-3 h-3" />
                <span>Backend: {health?.status === "ok" ? "Connected" : "Disconnected"}</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground ml-4">
                <ShieldCheck className="w-3 h-3" />
                <span>Mode: Privacy First</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground ml-4">
                <Mic className="w-3 h-3" />
                <span>Clone: Active</span>
              </div>
            </div>

            <button className="w-full py-1.5 px-3 flex items-center justify-center gap-2 text-xs font-medium bg-white/5 hover:bg-white/10 text-muted-foreground rounded border border-white/5 transition-colors">
              <Activity className="w-3 h-3" />
              System Monitor
            </button>
          </div>

          <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-4 border-t border-white/5">
            <span>Dark</span>
            <span>v1.0.0</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex min-w-0 h-full overflow-hidden">
        {children}
      </main>
    </div>
  );
}
