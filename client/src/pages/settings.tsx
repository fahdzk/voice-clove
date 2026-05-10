import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Settings2, Globe, Shield, Mic2, Activity, Loader2 } from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useHealthCheck } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

interface AppConfig {
  defaultEngine: string;
  defaultLanguage: string;
}

export default function Settings() {
  const { data: health } = useHealthCheck();
  const { toast } = useToast();

  const [config, setConfig] = useState<AppConfig>({
    defaultEngine: "kokoro",
    defaultLanguage: "en-US",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then(r => r.json())
      .then((data: AppConfig) => setConfig(data))
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultEngine: config.defaultEngine,
          defaultLanguage: config.defaultLanguage,
        }),
      });
      if (r.ok) {
        toast({ title: "Settings saved" });
      } else {
        throw new Error("Failed");
      }
    } catch {
      toast({ title: "Failed to save settings", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-background overflow-hidden">
      <div className="p-6 border-b border-border bg-card/50 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">Configure your default engine, language, and preferences.</p>
        </div>
        <Button
          className="bg-primary text-primary-foreground hover:bg-primary/90"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</> : "Save Settings"}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full">
        <div className="grid gap-8">

          {/* Backend status */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold tracking-tight">Backend Status</h2>
            </div>
            <div className="bg-card border border-border rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-2.5 h-2.5 rounded-full ${health?.status === "ok" ? "bg-[#39D353]" : "bg-destructive"}`} />
                <div>
                  <p className="text-sm font-medium">Voice Clove API Server</p>
                  <p className="text-xs text-muted-foreground">Local backend · handles DB + proxies to engines</p>
                </div>
              </div>
              <Badge variant="outline" className={health?.status === "ok" ? "border-[#39D353]/40 text-[#39D353] bg-[#39D353]/10" : "border-destructive/40 text-destructive"}>
                {health?.status === "ok" ? "Operational" : "Offline"}
              </Badge>
            </div>
          </section>

          {/* Default Parameters */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold tracking-tight">Default Generation Parameters</h2>
            </div>
            <div className="bg-card border border-border rounded-xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label>Default Engine</Label>
                <Select value={config.defaultEngine} onValueChange={v => setConfig(c => ({ ...c, defaultEngine: v }))}>
                  <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kokoro">Kokoro 82M (On-Device)</SelectItem>
                    <SelectItem value="openai-tts">OpenAI TTS (Cloud)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Default Language</Label>
                <Select value={config.defaultLanguage} onValueChange={v => setConfig(c => ({ ...c, defaultLanguage: v }))}>
                  <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en-US">English (US)</SelectItem>
                    <SelectItem value="en-GB">English (UK)</SelectItem>
                    <SelectItem value="es-ES">Spanish</SelectItem>
                    <SelectItem value="fr-FR">French</SelectItem>
                    <SelectItem value="de-DE">German</SelectItem>
                    <SelectItem value="ja-JP">Japanese</SelectItem>
                    <SelectItem value="zh-CN">Chinese (Simplified)</SelectItem>
                    <SelectItem value="ko-KR">Korean</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Output Format</Label>
                <Select defaultValue="wav">
                  <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="wav">WAV (Lossless)</SelectItem>
                    <SelectItem value="mp3">MP3 (Compressed)</SelectItem>
                    <SelectItem value="flac">FLAC (Lossless)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Sample Rate</Label>
                <Select defaultValue="24000">
                  <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="22050">22,050 Hz</SelectItem>
                    <SelectItem value="24000">24,000 Hz (Kokoro default)</SelectItem>
                    <SelectItem value="44100">44,100 Hz</SelectItem>
                    <SelectItem value="48000">48,000 Hz</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>

          {/* Preferences */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold tracking-tight">App Preferences</h2>
            </div>
            <div className="bg-card border border-border rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Telemetry & Analytics</Label>
                  <p className="text-xs text-muted-foreground">Voice Clove is local-first. We do not collect generation data.</p>
                </div>
                <Switch disabled checked={false} />
              </div>
              <Separator className="bg-border" />
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Auto-Play Generated Audio</Label>
                  <p className="text-xs text-muted-foreground">Automatically play audio when generation completes.</p>
                </div>
                <Switch defaultChecked />
              </div>
            </div>
          </section>

          {/* About */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold tracking-tight">About Voice Clove</h2>
            </div>
            <div className="bg-card border border-border rounded-xl p-6 flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Mic2 className="w-8 h-8 text-primary" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Voice Clove Studio</h3>
                <p className="text-sm text-muted-foreground">Version 1.0.0-beta</p>
              </div>
              <p className="text-sm text-muted-foreground max-w-md">
                A professional, local-first text-to-speech and voice cloning workstation.
                Built for privacy, speed, and uncompromising audio quality.
              </p>
              <div className="flex gap-4 pt-2">
                <Button variant="outline" className="bg-background">Check for Updates</Button>
                <Button variant="outline" className="bg-background">View Documentation</Button>
              </div>
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}
