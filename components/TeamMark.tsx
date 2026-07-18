const FLAGS: Record<string, string> = {
  ARG: "🇦🇷", BEL: "🇧🇪", BRA: "🇧🇷", CRO: "🇭🇷", ENG: "🏴", FRA: "🇫🇷",
  GER: "🇩🇪", MAR: "🇲🇦", MEX: "🇲🇽", NED: "🇳🇱", NOR: "🇳🇴", POR: "🇵🇹",
  ESP: "🇪🇸", SPA: "🇪🇸", SUI: "🇨🇭", SWI: "🇨🇭", MOR: "🇲🇦", USA: "🇺🇸",
};

const TEAM_COLORS: Record<string, string> = {
  ARG: "#dff3ff", BEL: "#f5e057", BRA: "#f8ec61", CRO: "#f5dddd", ENG: "#f2f3f4",
  FRA: "#dfe7ff", GER: "#ececeb", MAR: "#f9dfdf", MOR: "#f9dfdf", MEX: "#dff1e2", NED: "#ffe2ca",
  NOR: "#f8dfe4", POR: "#e0f1e5", ESP: "#ffe2c7", SPA: "#ffe2c7", SUI: "#f8dada", SWI: "#f8dada", USA: "#e2e9f8",
};

export function TeamMark({ code, name, large = false }: { code: string; name: string; large?: boolean }) {
  const normalized = code.toUpperCase();
  return <span
    className={`team-mark ${large ? "team-mark--large" : ""}`}
    style={{ "--team-bg": TEAM_COLORS[normalized] ?? "#eef3ed" } as React.CSSProperties}
    title={name}
    aria-label={`${name} team`}
  >{FLAGS[normalized] ?? normalized.slice(0, 2)}</span>;
}
