"use client";

import { useEffect, useRef } from "react";
import { Sparkles } from "lucide-react";
import { useReducedMotion } from "motion/react";
import {
  DynamicContainer,
  DynamicDescription,
  DynamicIsland,
  DynamicIslandProvider,
  DynamicTitle,
  useDynamicIslandSize,
  type SizePresets,
} from "@/components/ui/dynamic-island";
import { openAssistant } from "@/lib/open-assistant";

const STORY: { size: SizePresets; delay: number }[] = [
  { size: "compact", delay: 700 },
  { size: "large", delay: 2200 },
  { size: "tall", delay: 2600 },
  { size: "long", delay: 3400 },
  { size: "medium", delay: 2400 },
];

function IslandStory() {
  const reduce = useReducedMotion();
  const { state, setSize, scheduleAnimation } = useDynamicIslandSize();
  const started = useRef(false);

  useEffect(() => {
    if (reduce == null || started.current) return;
    started.current = true;
    if (reduce) {
      setSize("medium");
      return;
    }
    scheduleAnimation(STORY);
  }, [reduce, scheduleAnimation, setSize]);

  const intro = (
    <DynamicContainer className="flex h-full w-full items-center justify-center px-3">
      <DynamicDescription className="text-sm font-medium tracking-wide text-ivory">Kanoka</DynamicDescription>
    </DynamicContainer>
  );

  const compact = (
    <DynamicContainer className="flex h-full w-full items-center justify-between px-4">
      <DynamicDescription className="text-sm font-medium tracking-wide text-gold-300">
        <Sparkles className="h-4 w-4" />
      </DynamicDescription>
      <DynamicDescription className="text-sm font-semibold tracking-tight text-ivory">Kanoka</DynamicDescription>
    </DynamicContainer>
  );

  const large = (
    <DynamicContainer className="flex h-full w-full items-center justify-center px-6">
      <DynamicTitle className="font-display text-xl font-semibold tracking-tight text-ivory sm:text-2xl">
        Appliances for a house that runs itself.
      </DynamicTitle>
    </DynamicContainer>
  );

  const tall = (
    <DynamicContainer className="flex h-full w-full flex-col items-start justify-center gap-3 px-6 text-left">
      <DynamicDescription className="text-[0.65rem] uppercase tracking-[0.22em] text-gold-300">
        Kanoka Home Appliances
      </DynamicDescription>
      <DynamicTitle className="font-display text-2xl leading-tight text-ivory">From the laundry to the lounge.</DynamicTitle>
      <DynamicDescription className="text-sm leading-relaxed text-ivory/75">
        Washing machines, televisions, refrigerators, microwaves and cookers, ready to collect from four stations across Malawi.
      </DynamicDescription>
    </DynamicContainer>
  );

  const long = (
    <DynamicContainer className="flex h-full w-full items-center justify-center px-5">
      <DynamicTitle className="text-center text-sm font-medium tracking-wide text-ivory sm:text-base">
        Lilongwe · Blantyre · Mzuzu · Mangochi
      </DynamicTitle>
    </DynamicContainer>
  );

  const medium = (
    <DynamicContainer className="flex h-full w-full flex-col justify-end gap-2 px-3.5 pb-3 pt-3 text-left sm:justify-between sm:px-5 sm:py-4">
      <div>
        <DynamicTitle className="font-display text-lg leading-tight text-ivory sm:text-2xl">Not sure what fits the house?</DynamicTitle>
        <DynamicDescription className="mt-1 text-xs leading-snug text-ivory/70 sm:mt-2 sm:text-sm sm:leading-relaxed">
          Stock, bundles, and where you collect.
        </DynamicDescription>
      </div>
      <button
        type="button"
        onClick={openAssistant}
        className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-gold-500 px-3 py-2 text-sm font-medium text-indigo-950 transition hover:bg-gold-400 sm:mt-0 sm:py-2.5"
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" />
        Talk to AI Assistant
      </button>
    </DynamicContainer>
  );

  let view = intro;
  if (state.size === "compact") view = compact;
  else if (state.size === "large") view = large;
  else if (state.size === "tall") view = tall;
  else if (state.size === "long") view = long;
  else if (state.size === "medium") view = medium;

  return <DynamicIsland id="kanoka-story">{view}</DynamicIsland>;
}

export default function KanokaIsland() {
  return (
    <DynamicIslandProvider initialSize="default">
      <div className="h-[200px] w-full sm:h-[220px]">
        <IslandStory />
      </div>
    </DynamicIslandProvider>
  );
}
