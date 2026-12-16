import { cn } from "@/lib/utils";

export type KnowledgeTab = "library" | "templates" | "handoff" | "skills" | "tools";

type Props = {
  value: KnowledgeTab;
  onChange: (tab: KnowledgeTab) => void;
};

const TABS: { id: KnowledgeTab; label: string }[] = [
  { id: "library", label: "Library" },
  { id: "skills", label: "Skills" },
  { id: "tools", label: "Tools" },
  { id: "templates", label: "Reply templates" },
  { id: "handoff", label: "Human handoff" },
];

export function KnowledgeTabBar({ value, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Knowledge sections"
      className="mt-6 flex w-full gap-1 overflow-x-auto border-b border-border sm:gap-2"
    >
      {TABS.map((tab) => (
        <TabButton
          key={tab.id}
          id={tab.id}
          label={tab.label}
          selected={value === tab.id}
          onClick={() => onChange(tab.id)}
        />
      ))}
    </div>
  );
}

function TabButton(props: { id: KnowledgeTab; label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      id={`knowledge-tab-${props.id}`}
      aria-selected={props.selected}
      tabIndex={props.selected ? 0 : -1}
      onClick={props.onClick}
      className={cn(
        "relative -mb-px min-h-10 flex-1 whitespace-nowrap rounded-none border-b-2 bg-transparent px-3 py-2.5 text-sm outline-none transition-[color,border-color] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:min-h-0 sm:flex-none sm:px-4",
        props.selected
          ? "border-primary font-semibold text-foreground"
          : "border-transparent font-medium text-muted-foreground hover:border-border hover:text-foreground",
      )}
    >
      {props.label}
    </button>
  );
}
