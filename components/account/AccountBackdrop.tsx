const labels = [
  { text: "Showroom", className: "left-[26%] top-[18%]" },
  { text: "Washers", className: "left-[46%] top-[14%]" },
  { text: "Fridges", className: "right-[18%] top-[16%]" },
  { text: "Lilongwe", className: "right-[2%] top-[26%]" },
  { text: "Televisions", className: "left-[6%] top-[40%]" },
  { text: "Bundles", className: "left-[34%] top-[44%]" },
  { text: "Cookers", className: "left-[52%] top-[36%]" },
  { text: "Blantyre", className: "right-[16%] top-[38%]" },
  { text: "Warranty", className: "right-[4%] top-[48%]" },
  { text: "Microwaves", className: "left-[16%] top-[58%]" },
  { text: "Collection", className: "left-[40%] top-[64%]" },
  { text: "Mzuzu", className: "right-[24%] top-[60%]" },
  { text: "In stock", className: "right-[6%] top-[70%]" },
  { text: "Mangochi", className: "left-[8%] top-[76%]" },
];

export default function AccountBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <p className="absolute -left-[4%] top-[4%] font-display text-4xl leading-[0.9] tracking-tight text-ivory/25 sm:text-6xl lg:text-7xl">
        A house
        <br />
        that runs.
      </p>
      <p className="absolute -right-[6%] top-[8%] hidden text-right font-display text-4xl leading-[0.9] tracking-tight text-ivory/25 sm:block lg:text-6xl">
        Four
        <br />
        stations.
      </p>
      {labels.map((label) => (
        <span
          key={label.text}
          className={`absolute font-mono text-[0.65rem] uppercase tracking-[0.22em] text-ivory/35 sm:text-xs ${label.className}`}
        >
          {label.text}
        </span>
      ))}
      <p className="absolute bottom-[-0.18em] left-[-0.04em] font-display text-[28vw] font-medium leading-none tracking-tight text-ivory/15">
        kanoka
      </p>
    </div>
  );
}
