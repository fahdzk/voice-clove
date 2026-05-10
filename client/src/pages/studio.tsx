import { useState, useRef, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { 
  Play, Square, Download, Copy, MoreHorizontal, Settings2, 
  Upload, Mic, FileAudio, Check, AlertTriangle, Info,
  Volume2, RotateCcw, Zap, SlidersHorizontal, X, StopCircle
} from "lucide-react";
import { 
  useGenerateSpeech, useListVoices, useGetTtsStats, useClearGenerationHistory,
  getGetTtsStatsQueryKey, getGetGenerationHistoryQueryKey
} from "@workspace/api-client-react";
import { Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function Studio() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Form State
  const [text, setText] = useState("");
  const [engine, setEngine] = useState<"openai-tts" | "kokoro">("kokoro");
  const [voiceId, setVoiceId] = useState<string>("");
  const [openaiVoice, setOpenaiVoice] = useState<"alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer">("alloy");
  const [kokoroVoice, setKokoroVoice] = useState<string>("af_heart");
  const [language, setLanguage] = useState("en-US");
  const [styleTone, setStyleTone] = useState("Conversational");
  const [emotion, setEmotion] = useState("Neutral");
  const [steadiness, setSteadiness] = useState("Balanced");
  const [speed, setSpeed] = useState(1.00);
  const [pitch, setPitch] = useState(0.0);
  const [emotionExaggeration, setEmotionExaggeration] = useState(0.60);
  const [insertPause, setInsertPause] = useState(false);
  const [ssmlEnabled, setSsmlEnabled] = useState(false);

  // Audio Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentAudioUrl, setCurrentAudioUrl] = useState<string | null>(null);
  const [currentText, setCurrentText] = useState<string>("");
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [audioProgress, setAudioProgress] = useState<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const speakStartRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | undefined>(undefined);

  // Reference Voice Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  // View Full Log Dialog
  const [showLogDialog, setShowLogDialog] = useState(false);
  const [lastGeneration, setLastGeneration] = useState<any>(null);

  // Queries
  const { data: voicesData, isLoading: isLoadingVoices } = useListVoices();
  const { data: statsData, isLoading: isLoadingStats } = useGetTtsStats();
  const generateMutation = useGenerateSpeech();
  const clearHistoryMutation = useClearGenerationHistory();

  // Trigger a browser download for a given audio URL.
  const downloadAudio = useCallback(async (url: string | null | undefined) => {
    if (!url) {
      toast({
        title: "Nothing to download",
        description: "Generate some speech first.",
        variant: "destructive",
      });
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = url.split("/").pop() ?? "voice-clove.wav";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
    } catch (err) {
      toast({
        title: "Download failed",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    }
  }, [toast]);

  const copyAudioLink = useCallback(async (url: string | null | undefined) => {
    if (!url) {
      toast({ title: "Nothing to copy", variant: "destructive" });
      return;
    }
    const absolute = url.startsWith("http") ? url : `${window.location.origin}${url}`;
    try {
      await navigator.clipboard.writeText(absolute);
      toast({ title: "Link copied", description: absolute });
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  }, [toast]);

  const handleClearHistory = useCallback(() => {
    if (!window.confirm("Delete every saved generation and its audio file? This cannot be undone.")) {
      return;
    }
    clearHistoryMutation.mutate(undefined, {
      onSuccess: (result) => {
        toast({
          title: "History cleared",
          description: `${result.deletedCount} generation(s) removed.`,
        });
        setCurrentAudioUrl(null);
        setCurrentText("");
        setLastGeneration(null);
        queryClient.invalidateQueries({ queryKey: getGetTtsStatsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetGenerationHistoryQueryKey() });
      },
      onError: (err) => {
        toast({
          title: "Failed to clear history",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        });
      },
    });
  }, [clearHistoryMutation, queryClient, toast]);

  // Waveform Animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let phase = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const barWidth = 4;
      const barGap = 2;
      const numBars = Math.floor(canvas.width / (barWidth + barGap));
      const centerY = canvas.height / 2;
      for (let i = 0; i < numBars; i++) {
        const x = i * (barWidth + barGap);
        let height = 2;
        if (isPlaying) {
          const noise = Math.sin(phase + i * 0.5) * Math.cos(phase * 0.8 + i * 0.2);
          const envelope = Math.sin(Math.PI * (i / numBars));
          height = 4 + Math.abs(noise * envelope * 40);
        } else {
          height = 2 + Math.sin(i * 0.5) * 2;
        }
        ctx.fillStyle = isPlaying ? "#00E5FF" : "#1e40af";
        ctx.fillRect(x, centerY - height / 2, barWidth, height);
      }
      phase += 0.15;
      animationRef.current = requestAnimationFrame(draw);
    };
    draw();
    return () => { if (animationRef.current) cancelAnimationFrame(animationRef.current); };
  }, [isPlaying]);

  // Speak text using Web Speech API
  const speakText = useCallback((textToSpeak: string, rate: number, pitchVal: number, lang: string) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    clearInterval(progressTimerRef.current);

    const utter = new SpeechSynthesisUtterance(textToSpeak);
    utter.rate = Math.max(0.1, Math.min(10, rate));
    // pitch is -12..12 → 0..2
    utter.pitch = Math.max(0, Math.min(2, 1 + pitchVal / 12));
    utter.lang = lang;
    utter.volume = 1;

    // pick a matching browser voice if available
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find(v => v.lang.startsWith(lang.slice(0, 2)));
    if (match) utter.voice = match;

    const wordCount = textToSpeak.trim().split(/\s+/).length;
    const estimatedDuration = Math.max(1, Math.round((wordCount / 150) * 60 * 100) / 100 / rate);
    setAudioDuration(estimatedDuration);
    setAudioProgress(0);

    utter.onstart = () => {
      setIsPlaying(true);
      speakStartRef.current = Date.now();
      progressTimerRef.current = setInterval(() => {
        const elapsed = (Date.now() - speakStartRef.current) / 1000;
        setAudioProgress(Math.min(elapsed / estimatedDuration, 1));
      }, 100);
    };
    utter.onend = () => {
      setIsPlaying(false);
      setAudioProgress(1);
      clearInterval(progressTimerRef.current);
    };
    utter.onerror = () => {
      setIsPlaying(false);
      clearInterval(progressTimerRef.current);
    };

    utteranceRef.current = utter;
    window.speechSynthesis.speak(utter);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      clearInterval(progressTimerRef.current);
    };
  }, []);

  const togglePlayback = () => {
    if (isPlaying) {
      // Stop whichever source is playing.
      if (audioRef.current) {
        audioRef.current.pause();
      }
      window.speechSynthesis?.cancel();
      setIsPlaying(false);
      clearInterval(progressTimerRef.current);
      return;
    }

    // Prefer the real generated audio file if one is available.
    if (currentAudioUrl) {
      const existing = audioRef.current;
      const audio =
        existing && existing.src.endsWith(currentAudioUrl)
          ? existing
          : new Audio(currentAudioUrl);
      audioRef.current = audio;
      const dur = audioDuration || 0;
      audio.onplay = () => {
        setIsPlaying(true);
        speakStartRef.current = Date.now();
        progressTimerRef.current = setInterval(() => {
          const elapsed = (Date.now() - speakStartRef.current) / 1000;
          setAudioProgress(Math.min(elapsed / (dur || 1), 1));
        }, 100);
      };
      audio.onended = () => {
        setIsPlaying(false);
        setAudioProgress(1);
        clearInterval(progressTimerRef.current);
      };
      audio.onerror = () => {
        setIsPlaying(false);
        clearInterval(progressTimerRef.current);
      };
      audio.currentTime = 0;
      audio.play().catch(() => {});
      return;
    }

    // Last-resort fallback: browser Web Speech (only used if there's no real audio).
    if (!currentText) return;
    speakText(currentText, speed, pitch, language);
  };

  const formatSeconds = (s: number) => {
    const total = Math.round(s);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  };

  // File upload handlers
  const handleFileAccepted = (file: File) => {
    const allowed = ["audio/wav", "audio/mpeg", "audio/flac", "audio/ogg", "audio/mp4", "audio/x-flac"];
    if (!allowed.includes(file.type) && !file.name.match(/\.(wav|mp3|flac|ogg|m4a)$/i)) {
      toast({ title: "Invalid file", description: "Please upload a WAV, MP3, or FLAC audio file.", variant: "destructive" });
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      toast({ title: "File too large", description: "Maximum file size is 50MB.", variant: "destructive" });
      return;
    }
    setReferenceFile(file);
    toast({ title: "Audio file loaded", description: `${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB)` });
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileAccepted(file);
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileAccepted(file);
    e.target.value = "";
  };

  // Recording handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordingChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordingChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: "audio/webm" });
        const file = new File([blob], `recording-${Date.now()}.webm`, { type: "audio/webm" });
        setReferenceFile(file);
        stream.getTracks().forEach(t => t.stop());
        clearInterval(recordingTimerRef.current);
        setRecordingTime(0);
        toast({ title: "Recording saved", description: "Your recorded audio is ready to use as a reference voice." });
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingTime(0);
      recordingTimerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
    } catch (err) {
      toast({ title: "Microphone access denied", description: "Please allow microphone access to record audio.", variant: "destructive" });
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  useEffect(() => {
    return () => { clearInterval(recordingTimerRef.current); };
  }, []);

  const handleGenerate = () => {
    if (!text.trim()) {
      toast({ title: "Text required", description: "Please enter some text to generate speech.", variant: "destructive" });
      return;
    }
    if (engine !== "openai-tts" && engine !== "kokoro" && !voiceId) {
      toast({ title: "Voice required", description: "Please select a voice.", variant: "destructive" });
      return;
    }

    generateMutation.mutate({
      data: {
        text,
        engine,
        voiceId: voiceId ? parseInt(voiceId, 10) : null,
        openaiVoice: engine === "openai-tts" ? openaiVoice : null,
        kokoroVoice: engine === "kokoro" ? kokoroVoice : null,
        language, styleTone, emotion, steadiness, speed, pitch, emotionExaggeration,
      }
    }, {
      onSuccess: (result) => {
        setCurrentText(text);
        setLastGeneration({ ...result, engine, language, createdAt: new Date().toISOString() });
        queryClient.invalidateQueries({ queryKey: getGetTtsStatsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetGenerationHistoryQueryKey() });

        if (result.audioUrl) {
          // Real audio from Kokoro / OpenAI TTS — play via HTML Audio
          const engineLabel =
            engine === "openai-tts" ? "OpenAI" :
            engine === "kokoro" ? "Kokoro" :
            "TTS";
          toast({ title: "Speech generated", description: `Playing ${engineLabel} audio…` });
          setCurrentAudioUrl(result.audioUrl);
          const audio = new Audio(result.audioUrl);
          audioRef.current = audio;
          const dur = result.duration ?? 0;
          setAudioDuration(dur);
          setAudioProgress(0);
          audio.onplay = () => {
            setIsPlaying(true);
            speakStartRef.current = Date.now();
            progressTimerRef.current = setInterval(() => {
              const elapsed = (Date.now() - speakStartRef.current) / 1000;
              setAudioProgress(Math.min(elapsed / (dur || 1), 1));
            }, 100);
          };
          audio.onended = () => {
            setIsPlaying(false);
            setAudioProgress(1);
            clearInterval(progressTimerRef.current);
          };
          audio.onerror = () => {
            setIsPlaying(false);
            clearInterval(progressTimerRef.current);
          };
          audio.play().catch(() => {});
        } else {
          // No audio file came back from the server. Surface the failure instead of
          // silently falling back to browser TTS — that masks real engine errors.
          setCurrentAudioUrl(null);
          toast({
            title: "Generation produced no audio",
            description:
              "The server returned no audio file. Check the API logs and the selected engine.",
            variant: "destructive",
          });
        }
      },
      onError: (error) => {
        toast({ title: "Generation failed", description: String(error), variant: "destructive" });
      }
    });
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="flex w-full h-full overflow-hidden">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        id="reference-audio-input"
        type="file"
        accept="audio/wav,audio/mpeg,audio/flac,audio/ogg,audio/mp4,.wav,.mp3,.flac,.ogg,.m4a"
        className="sr-only"
        onChange={handleFileInputChange}
      />

      {/* Center: Studio Panel */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto border-r border-border bg-background">
        <div className="p-6 max-w-4xl mx-auto w-full space-y-8">
          
          {/* Section 1: Enter Text */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="w-6 h-6 rounded-full flex items-center justify-center p-0 bg-card">1</Badge>
                <h2 className="text-lg font-semibold tracking-tight">Enter Text</h2>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" className="h-8 text-muted-foreground hover:text-foreground">Import Text</Button>
                <Button variant="ghost" size="sm" className="h-8 text-muted-foreground hover:text-foreground" onClick={() => setText("")}>Clear</Button>
              </div>
            </div>
            
            <div className="relative">
              <Textarea 
                className="min-h-[200px] resize-y bg-card border-border text-base focus-visible:ring-primary/50"
                placeholder="Enter the text you want to synthesize..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={5000}
              />
              <div className="absolute bottom-3 right-3 text-xs text-muted-foreground">
                {text.length} / 5000 characters
              </div>
            </div>
            
            <div className="flex items-center justify-between text-sm text-muted-foreground pt-1">
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                  <Switch id="insert-pause" checked={insertPause} onCheckedChange={setInsertPause} />
                  <Label htmlFor="insert-pause" className="text-xs cursor-pointer">Insert Pause</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="ssml-toggle" checked={ssmlEnabled} onCheckedChange={setSsmlEnabled} />
                  <Label htmlFor="ssml-toggle" className="text-xs cursor-pointer">SSML</Label>
                </div>
              </div>
              <Info className="w-4 h-4" />
            </div>
          </section>

          {/* Section 2: Engine & Voice */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="w-6 h-6 rounded-full flex items-center justify-center p-0 bg-card">2</Badge>
              <h2 className="text-lg font-semibold tracking-tight">Engine & Voice</h2>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Engine</Label>
                <Select value={engine} onValueChange={(val) => setEngine(val as typeof engine)}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue placeholder="Select engine" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kokoro">Kokoro 82M (On-Device, Recommended)</SelectItem>
                    <SelectItem value="openai-tts">OpenAI TTS (Cloud)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Voice</Label>
                  <Link href="/voices" className="text-[10px] text-primary hover:underline">Manage Voices</Link>
                </div>
                {engine === "kokoro" ? (
                  <Select value={kokoroVoice} onValueChange={setKokoroVoice}>
                    <SelectTrigger className="bg-card border-border">
                      <SelectValue placeholder="Select Kokoro voice" />
                    </SelectTrigger>
                    <SelectContent className="max-h-80">
                      <div className="px-2 py-1 text-[10px] uppercase text-muted-foreground">American Female</div>
                      <SelectItem value="af_heart">Heart ❤️ (default)</SelectItem>
                      <SelectItem value="af_alloy">Alloy</SelectItem>
                      <SelectItem value="af_aoede">Aoede</SelectItem>
                      <SelectItem value="af_bella">Bella</SelectItem>
                      <SelectItem value="af_jessica">Jessica</SelectItem>
                      <SelectItem value="af_kore">Kore</SelectItem>
                      <SelectItem value="af_nicole">Nicole</SelectItem>
                      <SelectItem value="af_nova">Nova</SelectItem>
                      <SelectItem value="af_river">River</SelectItem>
                      <SelectItem value="af_sarah">Sarah</SelectItem>
                      <SelectItem value="af_sky">Sky</SelectItem>
                      <div className="px-2 py-1 mt-1 text-[10px] uppercase text-muted-foreground">American Male</div>
                      <SelectItem value="am_adam">Adam</SelectItem>
                      <SelectItem value="am_echo">Echo</SelectItem>
                      <SelectItem value="am_eric">Eric</SelectItem>
                      <SelectItem value="am_fenrir">Fenrir</SelectItem>
                      <SelectItem value="am_liam">Liam</SelectItem>
                      <SelectItem value="am_michael">Michael</SelectItem>
                      <SelectItem value="am_onyx">Onyx</SelectItem>
                      <SelectItem value="am_puck">Puck</SelectItem>
                      <SelectItem value="am_santa">Santa</SelectItem>
                      <div className="px-2 py-1 mt-1 text-[10px] uppercase text-muted-foreground">British Female</div>
                      <SelectItem value="bf_alice">Alice</SelectItem>
                      <SelectItem value="bf_emma">Emma</SelectItem>
                      <SelectItem value="bf_isabella">Isabella</SelectItem>
                      <SelectItem value="bf_lily">Lily</SelectItem>
                      <div className="px-2 py-1 mt-1 text-[10px] uppercase text-muted-foreground">British Male</div>
                      <SelectItem value="bm_daniel">Daniel</SelectItem>
                      <SelectItem value="bm_fable">Fable</SelectItem>
                      <SelectItem value="bm_george">George</SelectItem>
                      <SelectItem value="bm_lewis">Lewis</SelectItem>
                    </SelectContent>
                  </Select>
                ) : engine === "openai-tts" ? (
                  <Select value={openaiVoice} onValueChange={(v) => setOpenaiVoice(v as typeof openaiVoice)}>
                    <SelectTrigger className="bg-card border-border">
                      <SelectValue placeholder="Select OpenAI voice" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="alloy">Alloy (Neutral)</SelectItem>
                      <SelectItem value="nova">Nova (Warm female)</SelectItem>
                      <SelectItem value="shimmer">Shimmer (Soft female)</SelectItem>
                      <SelectItem value="echo">Echo (Calm male)</SelectItem>
                      <SelectItem value="fable">Fable (British male)</SelectItem>
                      <SelectItem value="onyx">Onyx (Deep male)</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Select value={voiceId} onValueChange={setVoiceId}>
                    <SelectTrigger className="bg-card border-border">
                      <SelectValue placeholder={isLoadingVoices ? "Loading voices..." : "Select voice"} />
                    </SelectTrigger>
                    <SelectContent>
                      {voicesData?.voices.map(v => (
                        <SelectItem key={v.id} value={v.id.toString()}>
                          {v.name} {v.isCloned ? "(Cloned)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Language</Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue placeholder="Select language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en-US">English (en-US)</SelectItem>
                    <SelectItem value="es-ES">Spanish</SelectItem>
                    <SelectItem value="fr-FR">French</SelectItem>
                    <SelectItem value="de-DE">German</SelectItem>
                    <SelectItem value="ja-JP">Japanese</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Style / Tone</Label>
                <Select value={styleTone} onValueChange={setStyleTone}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue placeholder="Select style" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Conversational">Conversational</SelectItem>
                    <SelectItem value="Formal">Formal</SelectItem>
                    <SelectItem value="Casual">Casual</SelectItem>
                    <SelectItem value="Enthusiastic">Enthusiastic</SelectItem>
                    <SelectItem value="Whisper">Whisper</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Emotion</Label>
                <Select value={emotion} onValueChange={setEmotion}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue placeholder="Select emotion" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Neutral">Neutral</SelectItem>
                    <SelectItem value="Happy">Happy</SelectItem>
                    <SelectItem value="Sad">Sad</SelectItem>
                    <SelectItem value="Angry">Angry</SelectItem>
                    <SelectItem value="Surprised">Surprised</SelectItem>
                    <SelectItem value="Fearful">Fearful</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Steadiness</Label>
                <Select value={steadiness} onValueChange={setSteadiness}>
                  <SelectTrigger className="bg-card border-border">
                    <SelectValue placeholder="Select steadiness" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Balanced">Balanced</SelectItem>
                    <SelectItem value="Stable">Stable</SelectItem>
                    <SelectItem value="Dynamic">Dynamic</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>

          {/* Section 3: Adjust Settings */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="w-6 h-6 rounded-full flex items-center justify-center p-0 bg-card">3</Badge>
              <h2 className="text-lg font-semibold tracking-tight">Adjust Settings</h2>
            </div>
            
            <div className="space-y-6 bg-card p-4 rounded-lg border border-border">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Speed</Label>
                  <Badge variant="secondary" className="font-mono text-[10px]">{speed.toFixed(2)}x</Badge>
                </div>
                <Slider value={[speed]} min={0.5} max={2.0} step={0.05} onValueChange={([val]) => setSpeed(val)} className="[&_[role=slider]]:bg-primary" />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Pitch</Label>
                  <Badge variant="secondary" className="font-mono text-[10px]">{pitch > 0 ? `+${pitch}` : pitch}</Badge>
                </div>
                <Slider value={[pitch]} min={-12} max={12} step={0.5} onValueChange={([val]) => setPitch(val)} className="[&_[role=slider]]:bg-primary" />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Emotion Exaggeration</Label>
                  <Badge variant="secondary" className="font-mono text-[10px]">{emotionExaggeration.toFixed(2)}</Badge>
                </div>
                <Slider value={[emotionExaggeration]} min={0} max={1.0} step={0.05} onValueChange={([val]) => setEmotionExaggeration(val)} className="[&_[role=slider]]:bg-primary" />
              </div>
            </div>
          </section>

          {/* Section 4: Reference Voice */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="w-6 h-6 rounded-full flex items-center justify-center p-0 bg-card">4</Badge>
              <h2 className="text-lg font-semibold tracking-tight">Reference Voice (Optional)</h2>
            </div>
            
            {referenceFile ? (
              <div className="border border-border rounded-lg p-4 flex items-center gap-3 bg-card">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <FileAudio className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{referenceFile.name}</p>
                  <p className="text-xs text-muted-foreground">{(referenceFile.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                  onClick={() => setReferenceFile(null)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <label
                htmlFor="reference-audio-input"
                className={`border-2 border-dashed rounded-lg p-8 flex flex-col items-center justify-center text-center transition-colors cursor-pointer group ${
                  isDragging ? "border-primary bg-primary/5" : "border-border bg-card/50 hover:bg-card hover:border-primary/50"
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 transition-transform group-hover:scale-110 ${isDragging ? "bg-primary/20" : "bg-primary/10"}`}>
                  <Upload className={`w-5 h-5 ${isDragging ? "text-primary" : "text-primary"}`} />
                </div>
                <p className="text-sm font-medium mb-1">
                  {isDragging ? "Drop file here" : "Drag & drop an audio file here, or click to browse"}
                </p>
                <p className="text-xs text-muted-foreground">WAV, MP3, FLAC · 3s – 30s recommended · Max 50MB</p>
              </label>
            )}
            
            <div className="flex gap-3">
              {isRecording ? (
                <Button
                  variant="outline"
                  className="w-full bg-destructive/10 border-destructive/40 hover:bg-destructive/20 text-destructive"
                  onClick={stopRecording}
                >
                  <StopCircle className="w-4 h-4 mr-2" />
                  Stop Recording · {formatTime(recordingTime)}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="w-full bg-card border-border hover:bg-card/80"
                  onClick={startRecording}
                >
                  <Mic className="w-4 h-4 mr-2" /> Record
                </Button>
              )}
            </div>
          </section>

          {/* Bottom Actions */}
          <div className="pt-6 pb-12 flex flex-col gap-4">
            <div className="flex gap-4">
              <Button variant="outline" className="px-8 border-border text-muted-foreground hover:text-foreground">
                <RotateCcw className="w-4 h-4 mr-2" /> Reset
              </Button>
              <Button 
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_20px_rgba(0,229,255,0.2)]"
                onClick={handleGenerate}
                disabled={generateMutation.isPending}
              >
                {generateMutation.isPending ? (
                  <span className="flex items-center gap-2"><Zap className="w-4 h-4 animate-pulse" /> Generating...</span>
                ) : (
                  <span className="flex items-center gap-2 font-bold"><Play className="w-4 h-4 fill-current" /> GENERATE SPEECH</span>
                )}
              </Button>
            </div>
            <div className="flex justify-center items-center gap-2 text-xs text-[#39D353]">
              <Check className="w-3 h-3" />
              100% Local Processing
            </div>
          </div>
          
        </div>
      </div>

      {/* Right: Output Panel */}
      <div className="w-[380px] flex-shrink-0 bg-card flex flex-col border-l border-border z-10 shadow-[-10px_0_30px_rgba(0,0,0,0.2)]">
        
        <div className="p-4 border-b border-border flex items-center justify-between bg-card/80 backdrop-blur-sm sticky top-0">
          <div className="flex items-center gap-3">
            <h3 className="font-semibold">Output</h3>
            <Badge variant="outline" className="bg-[#39D353]/10 text-[#39D353] border-[#39D353]/20 text-[10px] px-1.5 py-0">Ready</Badge>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <span className="text-[10px]">0.0s latency</span>
            <Button variant="ghost" size="icon" className="h-6 w-6">
              <MoreHorizontal className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="p-4 border-b border-border bg-[#0a0d14]">
          <canvas 
            ref={canvasRef} 
            width={348} 
            height={80} 
            className="w-full h-[80px] rounded-md bg-black/40 border border-white/5 mb-4" 
          />
          
          <div className="flex items-center gap-3">
            <Button 
              size="icon" 
              className={`h-10 w-10 shrink-0 ${isPlaying ? 'bg-primary/20 text-primary' : 'bg-primary text-primary-foreground'}`}
              onClick={togglePlayback}
              disabled={!currentText}
            >
              {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </Button>

            <div className="flex-1 space-y-1.5">
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#39D353] rounded-full transition-all duration-100"
                  style={{ width: `${audioProgress * 100}%` }}
                ></div>
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
                <span>{formatSeconds(audioProgress * audioDuration)}</span>
                <span>{formatSeconds(audioDuration)}</span>
              </div>
            </div>
            
            <Button variant="outline" size="sm" className="h-7 px-2 text-[10px] bg-transparent border-white/10" disabled={!currentAudioUrl}>
              1x
            </Button>
          </div>
          
          <div className="flex gap-2 mt-4">
            <Button
              className="flex-1 bg-white/10 hover:bg-white/20 text-xs h-8"
              disabled={!currentAudioUrl}
              onClick={() => downloadAudio(currentAudioUrl)}
            >
              <Download className="w-3 h-3 mr-2" /> Download
            </Button>
            <Button
              variant="outline"
              className="flex-1 bg-transparent border-white/10 text-xs h-8"
              disabled={!currentAudioUrl}
              onClick={() => copyAudioLink(currentAudioUrl)}
            >
              <Copy className="w-3 h-3 mr-2" /> Copy Link
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8 shrink-0 bg-transparent border-white/10" disabled={!currentText}>
              <SlidersHorizontal className="w-3 h-3" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-4 border-b border-border">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Job Details</h4>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Engine</span>
                <span className="font-mono text-xs">{engine}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Voice</span>
                <span className="font-medium text-primary">
                  {voicesData?.voices.find(v => v.id.toString() === voiceId)?.name ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Language</span>
                <span>{language}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Created</span>
                <span className="text-xs text-muted-foreground">
                  {lastGeneration ? new Date(lastGeneration.createdAt).toLocaleTimeString() : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Duration</span>
                <span className="font-mono text-xs">
                  {lastGeneration?.duration ? `${lastGeneration.duration.toFixed(1)}s` : "—"}
                </span>
              </div>
            </div>
            <Button
              variant="ghost"
              className="w-full mt-3 text-xs h-7 text-muted-foreground hover:text-foreground"
              onClick={() => setShowLogDialog(true)}
              disabled={!lastGeneration}
            >
              View Full Log
            </Button>
          </div>
          
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Recent</h4>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleClearHistory}
                  disabled={
                    clearHistoryMutation.isPending ||
                    !statsData?.recentGenerations?.length
                  }
                  className="text-[10px] text-red-400 hover:text-red-300 hover:underline disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  {clearHistoryMutation.isPending ? "Clearing…" : "Clear All"}
                </button>
                <Link href="/history" className="text-[10px] text-primary hover:underline">View All</Link>
              </div>
            </div>
            
            <div className="space-y-2">
              {isLoadingStats ? (
                Array(5).fill(0).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full bg-white/5 rounded-lg" />
                ))
              ) : statsData?.recentGenerations?.slice(0, 5).map((gen) => (
                <div key={gen.id} className="group flex items-center gap-3 p-2.5 rounded-lg hover:bg-white/5 border border-transparent hover:border-white/5 transition-colors cursor-pointer">
                  <Button 
                    size="icon" 
                    variant="ghost" 
                    className="h-8 w-8 rounded-full bg-white/5 shrink-0 group-hover:bg-primary/20 group-hover:text-primary transition-colors"
                    onClick={() => {
                      if (gen.audioUrl) {
                        setCurrentAudioUrl(gen.audioUrl);
                        setTimeout(() => togglePlayback(), 50);
                      }
                    }}
                  >
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  </Button>
                  
                  <div className="flex-1 min-w-0">
                    <p className="text-xs truncate font-medium text-foreground/90">{gen.text}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] text-muted-foreground font-mono">{gen.engine}</span>
                      <span className="w-1 h-1 rounded-full bg-white/20"></span>
                      <span className="text-[10px] text-muted-foreground">{gen.duration?.toFixed(1) || "0.0"}s</span>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      disabled={!gen.audioUrl}
                      onClick={() => downloadAudio(gen.audioUrl)}
                    >
                      <Download className="w-3 h-3" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-6 w-6">
                      <MoreHorizontal className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              ))}
              
              {!isLoadingStats && (!statsData?.recentGenerations || statsData.recentGenerations.length === 0) && (
                <div className="text-center py-6 text-sm text-muted-foreground border border-dashed border-border rounded-lg bg-black/20">
                  No recent generations
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* View Full Log Dialog */}
      <Dialog open={showLogDialog} onOpenChange={setShowLogDialog}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Generation Log</DialogTitle>
          </DialogHeader>
          {lastGeneration && (
            <div className="space-y-2 text-sm font-mono bg-background rounded-md p-4 border border-border">
              {[
                ["Engine", lastGeneration.engine],
                ["Language", lastGeneration.language],
                ["Duration", lastGeneration.duration ? `${lastGeneration.duration.toFixed(2)}s` : "n/a"],
                ["Audio URL", lastGeneration.audioUrl ?? "n/a"],
                ["Created", new Date(lastGeneration.createdAt).toLocaleString()],
                ["Status", "success"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-3">
                  <span className="text-muted-foreground w-24 shrink-0">{k}</span>
                  <span className="text-foreground break-all">{v}</span>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
