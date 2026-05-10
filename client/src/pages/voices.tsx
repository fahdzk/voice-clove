import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Mic, Plus, Search, Trash2, ShieldCheck, FileAudio, Upload } from "lucide-react";
import { 
  useListVoices, useCreateVoice, useDeleteVoice, getListVoicesQueryKey 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const formSchema = z.object({
  name: z.string().min(2, { message: "Name must be at least 2 characters." }),
  description: z.string().optional(),
  language: z.string().default("en-US"),
  referenceAudioPath: z.string().optional()
});

export default function Voices() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);

  const { data, isLoading } = useListVoices();
  const createVoice = useCreateVoice();
  const deleteVoice = useDeleteVoice();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      language: "en-US",
      referenceAudioPath: ""
    },
  });

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    createVoice.mutate({ data: values }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListVoicesQueryKey() });
        setIsCreateOpen(false);
        form.reset();
        toast({
          title: "Voice Created",
          description: "New voice has been added to your library.",
        });
      },
      onError: (error) => {
        toast({
          title: "Failed to create voice",
          description: String(error),
          variant: "destructive"
        });
      }
    });
  };

  const handleDelete = (id: number) => {
    deleteVoice.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListVoicesQueryKey() });
        toast({
          title: "Voice Deleted",
          description: "The voice has been removed.",
        });
      },
      onError: (error) => {
        toast({
          title: "Deletion failed",
          description: String(error),
          variant: "destructive"
        });
      }
    });
  };

  const filteredVoices = data?.voices?.filter(v => 
    v.name.toLowerCase().includes(search.toLowerCase()) || 
    (v.description && v.description.toLowerCase().includes(search.toLowerCase()))
  ) || [];

  return (
    <div className="flex-1 flex flex-col h-full bg-background overflow-hidden">
      <div className="p-6 border-b border-border bg-card/50 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Voice Library</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage builtin voices and your cloned models</p>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search voices..." 
              className="pl-9 w-64 bg-card border-border"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Plus className="w-4 h-4 mr-2" /> Add Voice
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px] border-border bg-card">
              <DialogHeader>
                <DialogTitle>Add New Voice</DialogTitle>
                <DialogDescription>
                  Create a new voice profile. You can clone a voice by providing a reference audio sample.
                </DialogDescription>
              </DialogHeader>
              
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Voice Name</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Studio Narrator" className="bg-background border-border" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Deep, resonant, professional" className="bg-background border-border" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="language"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Primary Language</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger className="bg-background border-border">
                              <SelectValue placeholder="Select language" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="en-US">English (US)</SelectItem>
                            <SelectItem value="en-GB">English (UK)</SelectItem>
                            <SelectItem value="es-ES">Spanish</SelectItem>
                            <SelectItem value="fr-FR">French</SelectItem>
                            <SelectItem value="de-DE">German</SelectItem>
                            <SelectItem value="ja-JP">Japanese</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="pt-2">
                    <FormLabel className="mb-2 block">Reference Audio (Optional)</FormLabel>
                    <input
                      id="voice-audio-input"
                      type="file"
                      accept="audio/wav,audio/mpeg,audio/flac,.wav,.mp3,.flac"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setVoiceFile(f);
                        e.target.value = "";
                      }}
                    />
                    {voiceFile ? (
                      <div className="border border-border rounded-lg p-3 flex items-center gap-3 bg-background/50">
                        <FileAudio className="w-5 h-5 text-primary shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm truncate">{voiceFile.name}</p>
                          <p className="text-xs text-muted-foreground">{(voiceFile.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                        <button type="button" onClick={() => setVoiceFile(null)} className="text-muted-foreground hover:text-destructive text-xs shrink-0">Remove</button>
                      </div>
                    ) : (
                      <label
                        htmlFor="voice-audio-input"
                        className="border-2 border-dashed border-border rounded-lg p-6 flex flex-col items-center justify-center text-center bg-background/50 hover:bg-background hover:border-primary/50 transition-colors cursor-pointer"
                      >
                        <Upload className="w-6 h-6 text-muted-foreground mb-2" />
                        <p className="text-sm">Click or drag file to clone voice</p>
                        <p className="text-xs text-muted-foreground mt-1">WAV, MP3 · Max 50MB</p>
                      </label>
                    )}
                  </div>
                  
                  <DialogFooter className="pt-4">
                    <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={createVoice.isPending}>
                      {createVoice.isPending ? "Creating..." : "Save Voice"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {isLoading ? (
            Array(8).fill(0).map((_, i) => (
              <div key={i} className="border border-border bg-card rounded-xl p-5 space-y-4">
                <div className="flex justify-between items-start">
                  <Skeleton className="w-10 h-10 rounded-full" />
                  <Skeleton className="w-16 h-5 rounded-full" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="w-3/4 h-5" />
                  <Skeleton className="w-1/2 h-4" />
                </div>
                <Skeleton className="w-full h-8 mt-4" />
              </div>
            ))
          ) : filteredVoices.length === 0 ? (
            <div className="col-span-full py-20 flex flex-col items-center justify-center text-muted-foreground">
              <Mic className="w-12 h-12 mb-4 opacity-20" />
              <h3 className="text-lg font-medium text-foreground">No voices found</h3>
              <p>Try adjusting your search or add a new voice.</p>
            </div>
          ) : (
            filteredVoices.map(voice => (
              <div key={voice.id} className="border border-border bg-card rounded-xl p-5 hover:border-primary/50 transition-colors group flex flex-col">
                <div className="flex justify-between items-start mb-4">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${voice.isCloned ? 'bg-primary/20 text-primary' : 'bg-white/10 text-foreground'}`}>
                    <Mic className="w-5 h-5" />
                  </div>
                  <Badge variant="outline" className={`text-[10px] uppercase tracking-wider ${
                    voice.isCloned 
                      ? 'border-primary/30 text-primary bg-primary/10' 
                      : 'border-white/10 text-muted-foreground'
                  }`}>
                    {voice.isCloned ? 'Cloned' : 'Built-in'}
                  </Badge>
                </div>
                
                <div className="flex-1">
                  <h3 className="font-semibold text-lg text-foreground truncate" title={voice.name}>{voice.name}</h3>
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2 h-10">
                    {voice.description || 'No description provided.'}
                  </p>
                </div>
                
                <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                    <ShieldCheck className="w-3.5 h-3.5" /> {voice.language}
                  </div>
                  
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                      <FileAudio className="w-4 h-4" />
                    </Button>
                    
                    {!voice.isBuiltin && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="bg-card border-border">
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Voice</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete '{voice.name}'? This action cannot be undone and will not affect existing generations that used this voice.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel className="bg-transparent border-border">Cancel</AlertDialogCancel>
                            <AlertDialogAction 
                              onClick={() => handleDelete(voice.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}