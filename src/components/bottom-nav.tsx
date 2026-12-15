"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, BarChart3, Building2, Settings, Users, Warehouse } from "lucide-react";
import { useIsAdmin, useIsExterno } from "@/lib/permissoes";
import { cn } from "@/lib/utils";
import styles from "./bottom-nav.module.css";

const TABS = [
  // Dashboard lista negócios: para Normal aparece desativado (a API recusa com 403).
  { href: "/dashboard", icon: BarChart3, label: "Dashboard", somenteAdmin: true },
  { href: "/", icon: Home, label: "Início" },
  { href: "/configuracoes", icon: Settings, label: "Configurações" },
];

/** Menu reduzido do usuário Externo: os seus pecuaristas, as fazendas deles e os frigoríficos. */
const TABS_EXTERNO = [
  { href: "/pecuaristas", icon: Users, label: "Pecuaristas", somenteAdmin: false },
  { href: "/fazendas", icon: Warehouse, label: "Fazendas", somenteAdmin: false },
  { href: "/compradores", icon: Building2, label: "Frigoríficos", somenteAdmin: false },
  { href: "/configuracoes", icon: Settings, label: "Configurações", somenteAdmin: false },
];

export function BottomNav() {
  const pathname = usePathname();
  const admin = useIsAdmin();
  const externo = useIsExterno();

  return (
    <nav className={cn(styles.nav, "pb-safe")}>
      <div className={cn(styles.bar, "glass-nav")}>
        {(externo ? TABS_EXTERNO : TABS).map(({ href, icon: Icon, label, somenteAdmin }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          if (somenteAdmin && !admin) {
            return (
              <span
                key={href}
                aria-disabled="true"
                aria-label={`${label} (disponível apenas para administradores)`}
                title="Disponível apenas para administradores"
                className={cn(styles.tab, "item-bloqueado")}
              >
                <Icon size={20} strokeWidth={2.25} />
                <span className={styles.label}>{label}</span>
              </span>
            );
          }
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={cn(styles.tab, active && styles.tabActive)}
            >
              <Icon size={20} strokeWidth={2.25} />
              <span className={styles.label}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
