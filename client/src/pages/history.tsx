import { useState } from "react";
import { 
  useGetGenerationHistory, useDeleteGeneration, getGetGenerationHistoryQueryKey 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Play, Download, Trash2, MoreHorizontal, FileAudio, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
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
import { Badge } from "@/components/ui/badge";

export default function History() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const limit = 20;
  const offset = (page - 1) * limit;

  const { data, isLoading } = useGetGenerationHistory({ limit, offset });
  const deleteMutation = useDeleteGeneration();

  const handleDelete = (id: number) => {
    deleteMutation.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGenerationHistoryQueryKey() });
        toast({
          title: "Generation deleted",
          description: "The audio generation has been removed from your history.",
        });
      },
      onError: (error) => {
        toast({
          title: "Failed to delete",
          description: String(error),
          variant: "destructive"
        });
      }
    });
  };

  const playAudio = (url: string | null | undefined) => {
    if (!url) return;
    const audio = new Audio(url);
    audio.play().catch(e => console.error("Playback failed:", e));
  };

  const totalPages = data ? Math.ceil(data.total / limit) : 1;

  return (
    <div className="flex-1 flex flex-col h-full bg-background overflow-hidden">
      <div className="p-6 border-b border-border bg-card/50 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Generation History</h1>
          <p className="text-muted-foreground text-sm mt-1">Review, play, and download your past speech generations.</p>
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search history..." 
            className="pl-9 w-64 bg-card border-border"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="grid grid-cols-12 gap-4 p-4 border-b border-border text-xs font-medium text-muted-foreground uppercase tracking-wider bg-card/50">
            <div className="col-span-5">Text Preview</div>
            <div className="col-span-2">Engine</div>
            <div className="col-span-2">Voice</div>
            <div className="col-span-1">Duration</div>
            <div className="col-span-2 text-right">Actions</div>
          </div>

          <div className="divide-y divide-border">
            {isLoading ? (
              Array(8).fill(0).map((_, i) => (
                <div key={i} className="grid grid-cols-12 gap-4 p-4 items-center">
                  <div className="col-span-5"><Skeleton className="h-5 w-3/4" /></div>
                  <div className="col-span-2"><Skeleton className="h-5 w-20" /></div>
                  <div className="col-span-2"><Skeleton className="h-5 w-24" /></div>
                  <div className="col-span-1"><Skeleton className="h-5 w-12" /></div>
                  <div className="col-span-2 flex justify-end"><Skeleton className="h-8 w-24" /></div>
                </div>
              ))
            ) : data?.items.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center text-muted-foreground">
                <FileAudio className="w-12 h-12 mb-4 opacity-20" />
                <h3 className="text-lg font-medium text-foreground">No generation history</h3>
                <p>Generate some speech in the Studio to see it here.</p>
              </div>
            ) : (
              data?.items.map(item => (
                <div key={item.id} className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-white/5 transition-colors group">
                  <div className="col-span-5 flex items-center gap-3 pr-4">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 shrink-0 rounded-full bg-primary/10 text-primary hover:bg-primary/20"
                      onClick={() => playAudio(item.audioUrl)}
                      disabled={!item.audioUrl}
                    >
                      <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
                    </Button>
                    <p className="text-sm truncate text-foreground/90 font-medium" title={item.text}>
                      {item.text}
                    </p>
                  </div>
                  
                  <div className="col-span-2 flex items-center">
                    <Badge variant="outline" className="font-mono text-[10px] bg-background border-border">
                      {item.engine}
                    </Badge>
                  </div>
                  
                  <div className="col-span-2 text-sm text-foreground/80 flex items-center gap-2">
                    {item.voiceName}
                    {item.cloned && <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4">Cloned</Badge>}
                  </div>
                  
                  <div className="col-span-1 text-xs text-muted-foreground font-mono">
                    {item.duration ? `${item.duration.toFixed(1)}s` : '-'}
                  </div>
                  
                  <div className="col-span-2 flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" disabled={!item.audioUrl}>
                      <Download className="w-4 h-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="bg-card border-border">
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Generation</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete this audio generation? This cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="bg-transparent border-border">Cancel</AlertDialogCancel>
                          <AlertDialogAction 
                            onClick={() => handleDelete(item.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
          
          {totalPages > 1 && (
            <div className="p-4 border-t border-border flex items-center justify-between bg-card/50">
              <span className="text-xs text-muted-foreground">
                Showing {offset + 1} to {Math.min(offset + limit, data?.total || 0)} of {data?.total || 0} entries
              </span>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="bg-card border-border"
                >
                  Previous
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="bg-card border-border"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}