# Powered By MidasCreed — Reusable Setup Guide

> **How to use this guide:** Give this entire markdown file to any AI coding assistant when setting up a new client website. It contains everything needed to add the **"Powered By MidasCreed"** credit and interactive link preview at the very bottom of the site's footer.

---

## Instructions for the AI

Add the **"Powered By MidasCreed"** component to the **very bottom of the website footer** (directly below the copyright line), linking to `https://www.midascreed.com/` with the static hover preview card.

Follow these 4 steps in order:

---

## Step 1: Install Required Packages

Check `package.json` and install any missing dependencies:

```bash
npm install @radix-ui/react-hover-card motion qss
```

*(If the project does not already have a `cn` utility in `lib/utils.ts`, also install `clsx` and `tailwind-merge`.)*

---

## Step 2: Ensure the `cn` Utility Exists

If `lib/utils.ts` (or `@/lib/utils`) does not exist yet, create it:

```ts
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

---

## Step 3: Add the Preview Image Asset

Ensure the MidasCreed preview image is placed at:

```text
public/LinkPreview.png
```

- If `public/LinkPreview.png` is not present in the project, ask the user for the `LinkPreview.png` file (or copy it from an existing MidasCreed project).

---

## Step 4: Create `components/ui/link-preview.tsx`

Create `components/ui/link-preview.tsx` with the following code:

```tsx
"use client";
import * as HoverCardPrimitive from "@radix-ui/react-hover-card";

import { encode } from "qss";
import React from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
} from "motion/react";

import { cn } from "@/lib/utils";

type LinkPreviewProps = {
  children: React.ReactNode;
  url: string;
  className?: string;
  width?: number;
  height?: number;
  quality?: number;
  layout?: string;
} & (
  | { isStatic: true; imageSrc: string }
  | { isStatic?: false; imageSrc?: never }
);

export const LinkPreview = ({
  children,
  url,
  className,
  width = 200,
  height = 125,
  quality = 50,
  layout = "fixed",
  isStatic = false,
  imageSrc = "",
}: LinkPreviewProps) => {
  let src;
  if (!isStatic) {
    const params = encode({
      url,
      screenshot: true,
      meta: false,
      embed: "screenshot.url",
      colorScheme: "dark",
      "viewport.isMobile": true,
      "viewport.deviceScaleFactor": 1,
      "viewport.width": width * 3,
      "viewport.height": height * 3,
    });
    src = `https://api.microlink.io/?${params}`;
  } else {
    src = imageSrc;
  }

  const [isOpen, setOpen] = React.useState(false);

  const [isMounted, setIsMounted] = React.useState(false);

  React.useEffect(() => {
    setIsMounted(true);
  }, []);

  const springConfig = { stiffness: 100, damping: 15 };
  const x = useMotionValue(0);

  const translateX = useSpring(x, springConfig);

  const handleMouseMove = (event: any) => {
    const targetRect = event.target.getBoundingClientRect();
    const eventOffsetX = event.clientX - targetRect.left;
    const offsetFromCenter = (eventOffsetX - targetRect.width / 2) / 2; // Reduce the effect to make it subtle
    x.set(offsetFromCenter);
  };

  return (
    <>
      {isMounted ? (
        <div className="hidden">
          <img
            src={src}
            width={width}
            height={height}
            alt="hidden image"
          />
        </div>
      ) : null}

      <HoverCardPrimitive.Root
        openDelay={50}
        closeDelay={100}
        onOpenChange={(open) => {
          setOpen(open);
        }}
      >
        <HoverCardPrimitive.Trigger
          onMouseMove={handleMouseMove}
          className={cn(className ?? "text-black dark:text-white")}
          href={url}
        >
          {children}
        </HoverCardPrimitive.Trigger>

        <HoverCardPrimitive.Content
          className="[transform-origin:var(--radix-hover-card-content-transform-origin)]"
          side="top"
          align="center"
          sideOffset={10}
        >
          <AnimatePresence>
            {isOpen && (
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.6 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: {
                    type: "spring",
                    stiffness: 260,
                    damping: 20,
                  },
                }}
                exit={{ opacity: 0, y: 20, scale: 0.6 }}
                className="shadow-xl rounded-xl"
                style={{
                  x: translateX,
                }}
              >
                <a
                  href={url}
                  className="block p-1 bg-white border-2 border-transparent shadow rounded-xl hover:border-neutral-200 dark:hover:border-neutral-800"
                  style={{ fontSize: 0 }}
                >
                  <img
                    src={isStatic ? imageSrc : src}
                    width={width}
                    height={height}
                    className="rounded-lg"
                    alt="preview image"
                  />
                </a>
              </motion.div>
            )}
          </AnimatePresence>
        </HoverCardPrimitive.Content>
      </HoverCardPrimitive.Root>
    </>
  );
};
```

---

## Step 5: Add to the Bottom of the Footer

In the project's footer component (e.g., `components/footer.tsx`):

1. Import `LinkPreview`:

```tsx
import { LinkPreview } from "@/components/ui/link-preview"
```

2. Place the following block at the **very bottom** of `<footer>` (outside the footer's inner padded container so it spans edge-to-edge):
   - **Background:** Always use a solid `bg-black` strip if the site's footer background is not already black.
   - **Fixed vertical height:** Keep the strip at a fixed `h-16` (`64px`) with centered flex alignment (`flex h-16 flex-col items-center justify-center`). Also check the main footer container's bottom padding so it doesn't leave excessive gap above this strip.
   - **Text color:** `"Powered By"` stays `text-gray-500` and **`"MidasCreed"` must always render in blue (`text-blue-500 hover:text-blue-400`)**—never white, black, or overridden by theme classes.

```tsx
<div
  id="powered-by-midascreed"
  className="flex h-16 flex-col items-center justify-center bg-black text-center text-gray-500"
>
  <p className="text-xs leading-tight">Powered By</p>
  <LinkPreview
    url="https://www.midascreed.com/"
    imageSrc="/LinkPreview.png"
    isStatic
    className="mt-0.5 inline-block text-sm font-medium leading-tight text-blue-500 hover:text-blue-400"
  >
    MidasCreed
  </LinkPreview>
</div>
```

*(Keep the existing client copyright text/styling in the main footer above it—this `bg-black` strip goes at the very bottom of `<footer>`.)*

---

## Step 6: Handle Floating / Overlapping Components

If the client website has any fixed/floating UI components (such as an AI chat bubble, support widget, WhatsApp button, or back-to-top button) that could overlap or visually interfere with the `#powered-by-midascreed` strip when scrolled to the bottom:

- Observe `#powered-by-midascreed` with an `IntersectionObserver` (re-attaching on route/pathname changes if needed) and hide those floating triggers while the strip is intersecting the viewport:

```tsx
const [hideOverBranding, setHideOverBranding] = useState(false);

useEffect(() => {
  const target = document.getElementById("powered-by-midascreed");
  if (!target || typeof IntersectionObserver === "undefined") return;
  const observer = new IntersectionObserver(
    ([entry]) => setHideOverBranding(Boolean(entry?.isIntersecting)),
    { threshold: 0.05 }
  );
  observer.observe(target);
  return () => observer.disconnect();
}, [pathname]);
```

- Apply `hideOverBranding` to hide the floating trigger (e.g., `className={hideOverBranding ? "hidden" : "flex"}`) so the `bg-black` branding strip remains clean and unobstructed.

---

## Verification Checklist

- [ ] `@radix-ui/react-hover-card`, `motion`, and `qss` are installed.
- [ ] `components/ui/link-preview.tsx` exists, compiles without TypeScript errors, and uses `cn(className ?? "text-black dark:text-white")` so `text-blue-500` is never overridden.
- [ ] `public/LinkPreview.png` is present.
- [ ] `"Powered By"` + **`MidasCreed`** sits in an edge-to-edge `bg-black` strip with fixed `h-16` (`64px`) height at the very bottom of `<footer>`, with `MidasCreed` always rendered in blue (`text-blue-500`).
- [ ] Hovering `MidasCreed` opens the preview card and clicking links to `https://www.midascreed.com/`.
- [ ] Any floating/fixed widgets (chat bubbles, FABs, back-to-top buttons) are hidden or cleared when `#powered-by-midascreed` enters the viewport.
