import type { ReactNode } from "react";
import {
  IconCalendar,
  IconChart,
  IconClock,
  IconHome,
  IconList,
  IconShield,
  IconUser,
  IconUsers,
} from "../components/icons";


export type RouteId =
  | "home"
  | "dashboard"
  | "atendimentos"
  | "calendario"
  | "busca"
  | "admin"
  | "logs"
  | "perfil"
  | "devs";

export interface NavItem {
  id: RouteId;
  label: string;
  path: string;
  icon: ReactNode;
  subtitle?: string;
  adminOnly?: boolean;
}

export const TM_NAV_ITEMS: NavItem[] = [
  { id: "home",
    label: "Início",
    path: "/",
    icon: <IconHome size={20} />
  },
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/dashboard",
    icon: <IconChart size={20} />,
    subtitle: "Visão geral da clínica",
  },
  {
    id: "atendimentos",
    label: "Atendimentos",
    path: "/atendimentos",
    icon: <IconList size={20} />,
    subtitle: "Histórico e agenda clínica",
  },
  {
    id: "calendario",
    label: "Calendário",
    path: "/calendario",
    icon: <IconCalendar size={20} />,
    subtitle: "Visão mensal dos atendimentos",
  },
  {
    id: "busca",
    label: "Pacientes",
    path: "/pacientes",
    icon: <IconUsers size={20} />,
    subtitle: "Buscar e gerenciar pacientes",
  },
  {
    id: "admin",
    label: "Admin",
    path: "/admin",
    icon: <IconShield size={20} />,
    subtitle: "Equipe e permissões",
    adminOnly: true,
  },
  {
    id: "logs",
    label: "Logs",
    path: "/logs",
    icon: <IconClock size={20} />,
    subtitle: "Histórico de auditoria do sistema",
    adminOnly: true,
  },
  {
    id: "perfil",
    label: "Perfil",
    path: "/perfil",
    icon: <IconUser size={20} />,
  },
  { id: "devs", label: "Devs", path: "/devs", icon: <IconUsers size={20} /> },
];
