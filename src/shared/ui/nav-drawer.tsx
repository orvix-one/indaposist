"use client";

/*
 * Navegación en pantallas angostas (IND-00.13). Bajo 960 px la barra lateral se oculta y se abre como panel
 * desde el botón de menú de la barra superior. Se cierra al navegar, con Escape o tocando fuera.
 */

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import styles from "./shell.module.css";

type NavDrawer = { open: boolean; setOpen: (open: boolean) => void };

const NavDrawerContext = createContext<NavDrawer>({ open: false, setOpen: () => undefined });

export function NavDrawerProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);

  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return <NavDrawerContext.Provider value={{ open, setOpen }}>{children}</NavDrawerContext.Provider>;
}

export function SidebarFrame({ children }: { children: ReactNode }) {
  const { open, setOpen } = useContext(NavDrawerContext);
  return (
    <>
      <aside id="app-navigation" className={styles.sidebar} aria-label="Navegación principal" data-open={open || undefined}>
        <button type="button" className={styles.drawerClose} aria-label="Cerrar menú" onClick={() => setOpen(false)}>
          <X aria-hidden />
        </button>
        {children}
      </aside>
      {open && <div className={styles.drawerBackdrop} aria-hidden onClick={() => setOpen(false)} />}
    </>
  );
}

export function NavToggle() {
  const { open, setOpen } = useContext(NavDrawerContext);
  return (
    <button
      type="button"
      className={styles.navToggle}
      aria-label="Abrir menú"
      aria-controls="app-navigation"
      aria-expanded={open}
      onClick={() => setOpen(true)}
    >
      <Menu aria-hidden />
    </button>
  );
}
