"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface Props {
  name: string;
  consequence: string;
  onDelete: () => void;
  disabled?: boolean;
  className?: string;
}

// For things that take effort to recreate. Single food and water entries delete straight away.
export function DeleteButton({ name, consequence, onDelete, disabled, className }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={cn("text-destructive hover:text-destructive hover:bg-destructive/10", className)}
        aria-label={`Delete ${name}`}
        onClick={() => setOpen(true)}
        disabled={disabled}
      >
        <Trash2 className="w-3.5 h-3.5" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="pr-10 leading-snug wrap-break-word">Delete {name}?</DialogTitle>
            <DialogDescription>{consequence} This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { setOpen(false); onDelete(); }}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
