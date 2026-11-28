import type { Metadata, Viewport } from "next";

import { Gallery } from "@/components/photography/Gallery";
import { SiteNav } from "@/components/ui";
import { days } from "@/data/days";

import "../photography.css";

const frames = days.reduce((n, s) => n + 1 + s.rows.flat().length, 0);

export const metadata: Metadata = {
  title: "Diary · Photographs | Trevor Kwan",
  description: `${frames} photographs by Trevor Kwan from ordinary days, kept as a diary by place and date.`,
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function Diary() {
  // The diary: the same page as the series, with places and dates for chapters.
  return (
    <div data-theme="dark" className="pg-root font-sans">
      <SiteNav pinned home="/" current="photographs" />
      <Gallery section="days" items={days} />
    </div>
  );
}
