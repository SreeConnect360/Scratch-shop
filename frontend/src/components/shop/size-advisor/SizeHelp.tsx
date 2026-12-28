import { useEffect, useMemo, useState } from "react";
import { Ruler } from "@/components/icons";
import { getDepartment, getSizeChart, getWear } from "@/lib/size-chart";
import { adviseSize, type Body } from "@/lib/size-fit";
import { readProfile, saveProfile } from "@/lib/size-profile";
import { SizeAdvisor, type AdvisedPiece, type AdvisorTab } from "./SizeAdvisor";

interface SizeHelpProps {
  piece: AdvisedPiece & { category?: string; type?: string; gender?: string };
  stock: Record<string, number>;
  onSelect: (size: string) => void;
  onAdd: (size: string) => void;
}

/** Opens the size advisor and the size chart. Shows nothing for pieces whose sizes have no measurements. */
export function SizeHelp({ piece, stock, onSelect, onAdd }: SizeHelpProps) {
  const [openTab, setOpenTab] = useState<AdvisorTab | null>(null);
  const [profile, setProfile] = useState<Body | null>(null);
  useEffect(() => setProfile(readProfile()), []);

  const { category, type, gender } = piece;
  const sizes = Object.keys(stock).join("|");
  const { chart, wear } = useMemo(() => {
    const sized = { category, type, gender, sizes: sizes.split("|").filter(Boolean) };
    return { chart: getSizeChart(sized), wear: getWear(sized) };
  }, [category, type, gender, sizes]);
  if (chart.length === 0) return null;

  // Someone who measured themselves may be buying this one for somebody else.
  const isForThem = profile !== null && (gender === "Unisex" || !gender || getDepartment(gender) === profile.department);
  const known = isForThem && profile ? adviseSize(chart, wear, profile)?.best : undefined;
  const close = () => setOpenTab(null);

  return (
    <>
      <div className="flex min-h-12 items-stretch overflow-hidden rounded-2xl border border-accent/40 bg-accent/10 text-sm">
        <button type="button" onClick={() => setOpenTab("find")} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/15">
          <Ruler className="h-5 w-5 shrink-0 text-accent-rose" />
          {known ? <span>Your size is <b>{known.size}</b> <span className="whitespace-nowrap text-muted-foreground">({known.match}% match)</span></span> : <span className="font-bold">Find my size</span>}
        </button>
        <button type="button" onClick={() => setOpenTab("chart")} className="shrink-0 cursor-pointer border-l border-accent/40 px-4 font-bold transition-colors hover:bg-accent/15">Size chart</button>
      </div>
      {openTab && (
        <SizeAdvisor
          piece={piece}
          chart={chart}
          wear={wear}
          department={getDepartment(gender)}
          profile={isForThem ? profile : null}
          startTab={openTab}
          isSoldOut={(size) => !stock[size]}
          onProfile={(body) => {
            saveProfile(body);
            setProfile(body);
          }}
          onSelect={(size) => {
            close();
            onSelect(size);
          }}
          onAdd={(size) => {
            close();
            onAdd(size);
          }}
          onClose={close}
        />
      )}
    </>
  );
}
