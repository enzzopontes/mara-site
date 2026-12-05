"use client"

import { MapPin, Navigation } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"

interface OutOfAreaDialogProps {
  isOpen: boolean
  onClose: () => void
  onRecenterIacanga: () => void
}

export function OutOfAreaDialog({
  isOpen,
  onClose,
  onRecenterIacanga,
}: OutOfAreaDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl p-6 text-center border-none shadow-2xl lg:bg-b-cream lg:font-b-body lg:rounded-[28px]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-[#FFB800] mb-3 max-lg:bg-[#FFF0C2] lg:bg-[#FFF0C2] max-lg:text-b-red lg:text-b-red">
          <MapPin className="h-7 w-7" />
        </div>

        <DialogHeader className="text-center">
          <DialogTitle className="text-lg font-black text-neutral-900 tracking-tight max-lg:text-b-ink lg:text-b-ink">
            Fora da área de entrega
          </DialogTitle>
          <DialogDescription className="text-sm text-neutral-600 mt-2 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            Só entregamos em{" "}
            <strong className="text-neutral-900 font-bold max-lg:text-b-ink lg:text-b-ink">Iacanga/SP</strong>. Mova o
            mapa até essa região pra continuar.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 flex flex-col gap-2">
          <Button
            type="button"
            onClick={onRecenterIacanga}
            className="w-full h-11 rounded-xl bg-[#FFB800] text-neutral-950 font-bold hover:bg-[#E5A600] active:scale-98 transition-all max-lg:hover:bg-b-red-dark lg:hover:bg-b-red-dark max-lg:bg-b-red lg:bg-b-red max-lg:text-white lg:text-white max-lg:rounded-full lg:rounded-full max-lg:font-extrabold lg:font-extrabold"
          >
            <Navigation className="h-4 w-4 mr-2" />
            Centralizar em Iacanga
          </Button>

          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="w-full h-10 rounded-xl text-neutral-600 hover:text-neutral-900 font-medium max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:text-b-ink lg:hover:text-b-ink"
          >
            Entendi, vou mover o mapa
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
