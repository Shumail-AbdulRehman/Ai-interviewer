import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { hasSidebar, loadingPlace, type LoadingShape } from "@/lib/loadingModel";
import { Brand, BrandMark } from "./Brand";
import { Page } from "./Page";

/** One grey bar where text, a number or a chart will be. */
export function Bone({ className }: { className: string }) {
  return <span className={`skel ${className}`} />;
}

const times = (count: number, draw: (index: number) => ReactNode) => Array.from({ length: count }, (_, index) => draw(index));
// Rows of different length read as text, not as a barcode.
const widths = ["w-3/5", "w-2/5", "w-1/2", "w-[45%]", "w-[55%]"];

function Rows({ count, avatar = false }: { count: number; avatar?: boolean }) {
  return (
    <div className="mt-6 border-b border-line">
      {times(count, index => (
        <div key={index} className="flex items-center gap-4 border-t border-line py-[17px]">
          {avatar && <Bone className="size-[34px] flex-none rounded-full!" />}
          <span className="grid min-w-0 flex-1 gap-2"><Bone className={`h-4 max-w-[280px] ${widths[index % widths.length]}`} /><Bone className="h-3 w-1/3 max-w-[160px]" /></span>
          <Bone className="h-4 w-16 max-[900px]:w-10" />
        </div>
      ))}
    </div>
  );
}

function Numbers({ count, className }: { count: number; className: string }) {
  return <div className={className}>{times(count, index => <div key={index}><Bone className="h-3 w-20 max-w-full" /><Bone className="mt-[10px] h-6 w-12" /></div>)}</div>;
}

const bars = ["h-[35%]", "h-[60%]", "h-[85%]", "h-[50%]", "h-full", "h-[70%]", "h-[40%]"];

function ChartPanel() {
  return (
    <div className="pan"><Bone className="h-4 w-36" /><Bone className="mt-2 h-3 w-24" />
      <div className="mt-6 flex h-40 items-end gap-3">{bars.map(height => <Bone key={height} className={`flex-1 rounded-b-none! ${height}`} />)}</div>
    </div>
  );
}

function ListPanel() {
  return (
    <div className="pan"><Bone className="h-4 w-32" />
      <div className="mt-6 grid gap-6">{times(4, index => <span key={index} className="grid gap-2"><Bone className={`h-3 ${widths[index]}`} /><Bone className="h-[10px] w-full" /></span>)}</div>
    </div>
  );
}

const shapes: Record<LoadingShape, () => ReactNode> = {
  overview: () => <><Numbers count={4} className="kp" /><div className="g2"><ChartPanel /><ListPanel /></div><Rows count={3} avatar /></>,
  table: () => <><div className="mt-6 flex gap-3"><Bone className="h-10 w-56 max-w-full" /><Bone className="h-10 w-40 max-[900px]:hidden" /></div><Rows count={6} avatar /></>,
  results: () => <><Bone className="mt-6 h-5 w-full max-w-[620px]" /><Bone className="mt-3 h-5 w-2/3 max-w-[460px]" /><Numbers count={5} className="nums" /><div className="g2"><ListPanel /><ChartPanel /></div><Rows count={4} avatar /></>,
  report: () => (
    <div className="rep">
      <div><Bone className="h-16 w-36" /><Bone className="mt-6 h-28 w-full" /><div className="mt-6 grid gap-5">{times(5, index => <Bone key={index} className={`h-4 ${widths[index]}`} />)}</div></div>
      <div className="grid gap-3"><Bone className="h-5 w-full" /><Bone className="h-5 w-2/3" />
        {times(2, index => <div key={index} className="pan mt-6 grid grid-cols-2 gap-x-10 gap-y-3"><Bone className="h-3 w-24" /><Bone className="h-3 w-20" /><Bone className="h-4 w-full" /><Bone className="h-4 w-5/6" /><Bone className="h-4 w-3/4" /><Bone className="h-4 w-1/2" /></div>)}
      </div>
    </div>
  ),
  cards: () => <><Bone className="mt-4 h-4 w-full max-w-[560px]" /><div className="mt-7 grid max-w-[980px] gap-4">{times(3, index => <div key={index} className="pan grid gap-3"><Bone className={`h-5 ${widths[index]}`} /><Bone className="h-3 w-28" /><Bone className="mt-2 h-4 w-4/5" /><Bone className="h-4 w-3/5" /><Bone className="mt-2 h-16 w-full" /></div>)}</div></>,
  steps: () => <div className="chk mt-7 max-w-[660px]">{times(4, index => <div key={index} className="-mt-px flex items-center gap-4 border border-line px-6 py-[22px] first:rounded-t-(--r-lg) last:rounded-b-(--r-lg)"><Bone className="size-[26px] flex-none rounded-full!" /><Bone className={`h-4 ${widths[index]}`} /></div>)}</div>,
  form: () => <div className="mt-8 grid max-w-[520px] gap-7">{times(3, index => <span key={index} className="grid gap-[10px]"><Bone className="h-4 w-28" /><Bone className="h-11 w-full" /></span>)}<Bone className="h-[50px] w-40" /></div>,
  student: () => <><div className="g2 mt-7!"><div className="skel hero-wait" /><ListPanel /></div><Rows count={4} /></>,
  plain: () => <><Bone className="mt-5 h-4 w-full max-w-[420px]" /><Bone className="mt-7 h-11 w-full max-w-[420px]" /><Bone className="mt-5 h-[50px] w-36" /></>,
};

/** The outline of the page at this address while it loads. */
export function PageSkeleton({ title }: { title?: string }) {
  const place = loadingPlace(useLocation().pathname);
  const heading = title ?? place.title;
  return (
    <Page busy>
      <p role="status" className="sr">Loading</p>
      <div className="top" />
      {heading ? <h1 tabIndex={-1} className="wrap-anywhere">{heading}</h1> : <Bone className="mt-2 h-9 w-64 max-w-[70%]" />}
      <div aria-hidden="true">{shapes[place.shape]()}</div>
    </Page>
  );
}

/** Course names on their way, in the sidebar. */
export function CoursesSkeleton() {
  return (
    <div aria-hidden="true">
      {times(2, index => (
        <div key={index} className="flex min-h-[54px] items-center gap-[11px] px-2"><Bone className="on-shell size-9 flex-none rounded-[9px]!" />
          <span className="grid flex-1 gap-2"><Bone className={`on-shell h-3 ${index ? "w-3/5" : "w-4/5"}`} /><Bone className="on-shell h-[10px] w-2/5" /></span></div>
      ))}
    </div>
  );
}

/** The mark with its two halves taking turns. For a moment that has no page of its own yet. */
export function Opening({ children }: { children: ReactNode }) {
  return (
    <main className="end min-h-dvh!" aria-busy="true">
      <div className="text-center"><span className="joining" aria-hidden="true"><BrandMark /></span><p role="status">{children}</p></div>
    </main>
  );
}

/** The whole app while we find out who is signed in: the same frame and page outline that follow, so nothing jumps. */
export function AppSkeleton({ fresh = false }: { fresh?: boolean }) {
  const { pathname } = useLocation();
  if (!hasSidebar(pathname)) return <Opening>Opening your interview</Opening>;
  return (
    <div className={`app${fresh ? " fresh" : ""}`}>
      <div className="side" aria-hidden="true">
        <Brand />
        <div className="scroll"><div className="flex min-h-[42px] items-center px-[11px]"><Bone className="on-shell h-3 w-24" /></div><div className="grp"><Bone className="on-shell h-3 w-16" /></div><CoursesSkeleton /></div>
        <div className="flex min-h-14 items-center gap-[11px] rounded-(--r-lg) bg-white p-2 inset-ring inset-ring-line"><Bone className="size-[34px] flex-none rounded-full!" /><span className="grid flex-1 gap-2"><Bone className="h-3 w-3/5" /><Bone className="h-[10px] w-1/3" /></span></div>
      </div>
      <div className="mnav" aria-hidden="true"><span className="brand"><BrandMark /></span><Bone className="mb-2 h-11 flex-1" /></div>
      <PageSkeleton />
    </div>
  );
}
