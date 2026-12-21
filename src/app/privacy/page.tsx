import { SiteFooter, SiteHeader } from "@/components/site-header";

export const metadata = { title: "Privacy & consent", description: "What Kasauti does with photos: what is sent, what is stored, for how long, and how to delete it." };

const ROWS: [string, string, string][] = [
  ["Your try-on photo (shopper)", "Sent to Clothsy AI to make the try-on. Not stored by us — it lives only in your browser and in the request.", "Clothsy keeps an upload id for 24 h"],
  ["A few numbers from your photo", "Skin-tone angle, shoulder/waist/hip ratios and a 64 px grey head crop, measured on your device, used to check the result.", "Deleted with your session"],
  ["Your try-on result", "Stored so you can come back to it. Never shown to anyone else.", "7 days, then deleted automatically"],
  ["Panel member photos", "Consenting adults who signed a written form, shown under an alias only. The hackathon demo panel instead uses licensed Pexels stock photos, credited on each member.", "Until consent is withdrawn — then deleted with every render of them"],
  ["Cookies", "One session cookie (consent, judge code) and one for admins. No analytics, no ads, no third-party trackers.", "30 days"],
];

export default function Privacy() {
  return (
    <div className="theme-paper min-h-dvh">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-4xl px-5 pt-16">
        <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Privacy & consent</p>
        <h1 className="mt-3 font-display text-5xl font-medium leading-[1.05] tracking-tight">Your photo is yours.</h1>
        <p className="mt-6 text-[17px] leading-relaxed text-[var(--muted)]">Plain answers to what happens to images in Kasauti and the Khara demo store.</p>
        <table className="mt-12 w-full text-left text-[15px]">
          <caption className="sr-only">What is processed, how and for how long</caption>
          <thead><tr className="border-b border-ink text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]"><th scope="col" className="py-2 pr-4 font-medium">What</th><th scope="col" className="py-2 pr-4 font-medium">What happens</th><th scope="col" className="py-2 font-medium">How long</th></tr></thead>
          <tbody>
            {ROWS.map(([w, h, l]) => (
              <tr key={w} className="border-b border-[var(--rule)] align-top">
                <th scope="row" className="py-4 pr-4 font-medium">{w}</th>
                <td className="py-4 pr-4 leading-relaxed text-[var(--muted)]">{h}</td>
                <td className="py-4 text-[var(--muted)]">{l}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <section className="mt-14 space-y-4 leading-relaxed text-[var(--muted)]">
          <h2 className="font-display text-3xl text-[var(--fg)]">What we never do</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>We never infer age, ethnicity, religion or any other sensitive trait. Skin tone on the panel is chosen by the person, not guessed.</li>
            <li>We never build face embeddings or use face recognition.</li>
            <li>We never use photos of minors or public figures. Shoppers confirm they are 18+ and that the photo is of them.</li>
            <li>We never train models on your images.</li>
          </ul>
          <h2 className="pt-6 font-display text-3xl text-[var(--fg)]">Who else sees it</h2>
          <p><strong className="text-[var(--fg)]">Clothsy AI</strong> generates the try-on. For the check, a reduced copy (≤ 768 px) of the result and, for shoppers, of your photo goes to <strong className="text-[var(--fg)]">Anthropic's Claude</strong>, which describes whether the garment details and cultural markers survived. Both act as processors for this request; see their policies for their retention.</p>
          <h2 className="pt-6 font-display text-3xl text-[var(--fg)]">Delete everything</h2>
          <p>Every try-on sheet has a <strong className="text-[var(--fg)]">Delete my data</strong> link. It removes your try-ons, their stored images, the numbers measured from your photo and our session with you, immediately. Panel members can withdraw at any time; their photo and every render of them are deleted.</p>
          <p className="text-[13px]">Try-on images are AI-generated and carry an embedded label saying so. We serve them byte-for-byte so the label stays intact.</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
