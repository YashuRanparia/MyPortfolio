import { requireAdmin } from '../../../lib/auth';
import { db } from '../../../db';
import { HUBS } from '../../../db/schema';
import { HINTS, withDefaults } from '../../../lib/hubs';
import Upload from '../../../components/Upload';
import { saveSettings } from '../../../lib/admin-actions';

export default async function Settings() {
  await requireAdmin();
  const s = await db.query.settings.findFirst();
  const hubs = withDefaults(s?.hubs);
  return (
    <>
      <p className="eye">Site</p>
      <h1>Settings</h1>
      <form action={saveSettings} className="stack">
        <section className="card stack">
          <h2>Identity</h2>
          <label>Your name<input name="siteName" required defaultValue={s?.siteName} /></label>
          <label>Role line <small>(small label above the tagline, e.g. AI / Python Developer · India)</small><input name="role" maxLength={80} defaultValue={s?.role} /></label>
          <label>Tagline <small>(wrap a word in *asterisks* for the italic accent)</small><textarea name="tagline" rows={2} maxLength={300} defaultValue={s?.tagline} /></label>
          <label>Resume (PDF) <small>(when set, the top-right button becomes “Résumé”)</small><Upload name="resumeUrl" defaultValue={s?.resumeUrl} accept="application/pdf" /></label>
        </section>
        <h2>Sections</h2>
        <p className="sub">Each section&apos;s name, heading (use *asterisks* for the italic accent) and particle colour.</p>
        <div className="cols">
          {HUBS.map((h) => (
            <fieldset key={h} style={{ ['--col' as string]: hubs[h].color }}>
              <legend>{h === 'work' ? 'experience' : h}</legend>
              <p className="note">{HINTS[h].note}</p>
              <label>Name<input name={`${h}.name`} required maxLength={30} defaultValue={hubs[h].name} /></label>
              <label>Heading<textarea name={`${h}.blurb`} rows={2} maxLength={300} defaultValue={hubs[h].blurb} /></label>
              <label>Colour<input type="color" name={`${h}.color`} defaultValue={hubs[h].color} /></label>
            </fieldset>
          ))}
        </div>
        <div><button>Save settings</button></div>
      </form>
    </>
  );
}
