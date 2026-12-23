// Screens2.jsx - study plan screens: countdown, today, plan setup, calendar, and review cards.
import React, { useEffect, useRef, useState } from "react";
import { countdownParts, formatCountdown } from "../gateStorage.js";
import { Inline } from "./blocks.jsx";
import { MAX_DAYS, MIN_DAYS, buildSchedule, dateKey, dayDone, dayNumber, dayStatus, endDate, extraRoutes, fmtDate, parseKey } from "./plan.js";
import { routes } from "./progress.js";
import { clearCard, dueCards, gradeCard, masterCard, recordClear } from "./review.js";

export const PLAN_CSS = `
.pl-head .pl-row{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;color:#9aa8c4;font-size:.88rem}
.pl-day{font-size:1.3rem;font-weight:800;margin:8px 0 4px}
.pl-count{font-weight:700;color:#9cc0ff;font-variant-numeric:tabular-nums;font-size:1.02rem}
.pl-task{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid #25344f;text-decoration:none;color:inherit}
.pl-task:first-of-type{border-top:0}
.pl-chip{flex:none;font-size:.72rem;font-weight:700;padding:3px 10px;border-radius:999px;background:#1b2740;color:#9aa8c4}
.pl-chip.completed{background:#12351f;color:#7fe0ab}.pl-chip.today{background:#16306b;color:#9cc0ff}.pl-chip.missed{background:#3a1717;color:#ffc9c7}
.pl-card.today{border-color:#4f8cff}
.pl-card.missed{border-color:#6b2b2b}
.pl-input{width:100%;padding:12px;border-radius:10px;border:1px solid #25344f;background:#0c1527;color:#e8edf8;font:inherit}
.pl-label{display:block;margin:12px 0 6px;color:#9aa8c4;font-size:.85rem}
.pl-presets{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.pl-presets .sa-btn{min-height:40px;padding:6px 14px}
.pl-presets .on{background:#16306b;border-color:#4f8cff}
.pl-prev{margin:6px 0 0;color:#c7d1e6;font-size:.9rem}
`;

function useNow(ms) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function CountdownCard({ plan }) {
  const now = useNow(1000);
  const today = dateKey(new Date(now));
  const n = dayNumber(plan, today);
  const e = parseKey(endDate(plan));
  const endMs = e ? new Date(e.getFullYear(), e.getMonth(), e.getDate(), 23, 59, 59, 999).getTime() : null;
  const label = n < 1 ? `Starts ${fmtDate(plan.startDate)}` : n > plan.days ? "Plan finished" : `Day ${n} of ${plan.days}`;
  return (
    <div className="sa-card pl-head">
      <div className="pl-row"><span>Today: {today}</span><span>Ends: {endDate(plan)}</span></div>
      <div className="pl-day">{label}</div>
      <div className="pl-count">{formatCountdown(countdownParts(endMs, now))}</div>
    </div>
  );
}

export function TodayCard({ plan, schedule, today, ctx }) {
  const day = schedule.days.find((d) => d.date === today);
  let body;
  if (!day) {
    body = <p className="sa-p">{today < plan.startDate ? `Your plan starts on ${fmtDate(plan.startDate)}.` : "Your plan has ended. Keep reviewing your cards."}</p>;
  } else if (day.type === "mock") {
    const m = ctx.mocks.mocks[day.mock];
    body = (
      <a className="pl-task" href={extraRoutes.mock(day.mock)}>
        <span>Mock exam {day.mock}{m && m.attempts.length ? ` · best ${m.best}%` : ""}</span>
        <span className={`pl-chip ${dayDone(day, ctx) ? "completed" : "today"}`}>{dayDone(day, ctx) ? "Passed" : "Take it"}</span>
      </a>
    );
  } else if (!day.topicIds.length) {
    body = <p className="sa-p">Review day. Catch up on anything missed or clear your review cards.</p>;
  } else {
    body = day.topicIds.map((id) => {
      const t = ctx.topicsById[id];
      if (!t) return null;
      const done = dayDone({ type: "work", topicIds: [id] }, ctx);
      return (
        <a key={id} className="pl-task" href={routes.topic(id)}>
          <span>{t.subject}: {t.title}</span>
          <span className={`pl-chip ${done ? "completed" : "today"}`}>{done ? "Done" : "To do"}</span>
        </a>
      );
    });
  }
  return (
    <div className="sa-card">
      <h2>Today{day ? ` · Day ${day.n}` : ""}</h2>
      {body}
    </div>
  );
}

export function PlanSetup({ plan, topics, subjects, today, onSave, onCancel }) {
  const [start, setStart] = useState(plan ? plan.startDate : today);
  const [days, setDays] = useState(plan ? String(plan.days) : "30");
  const n = Math.round(Number(days));
  const valid = Boolean(parseKey(start)) && Number.isFinite(n) && n >= MIN_DAYS && n <= MAX_DAYS;
  const draft = valid ? { startDate: start, days: n } : null;
  const sched = draft ? buildSchedule(draft, topics, subjects) : null;
  const perDay = sched && sched.workDays ? Math.ceil(sched.totalTopics / sched.workDays) : 0;
  const first = sched ? sched.days.slice(0, 6) : [];
  return (
    <div className="sa-card">
      <h2>{plan ? "Change your plan" : "Set up your plan"}</h2>
      <p className="sa-p">Pick the day you start and how many days you have. Your topics are spread over those days. Every 3rd day is a mock exam.</p>
      <label className="pl-label" htmlFor="pl-start">Start date</label>
      <input id="pl-start" className="pl-input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      <label className="pl-label" htmlFor="pl-days">Number of days ({MIN_DAYS} to {MAX_DAYS})</label>
      <input id="pl-days" className="pl-input" type="number" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
      <div className="pl-presets">
        {[7, 14, 30, 60].map((d) => (
          <button key={d} type="button" className={`sa-btn ${n === d ? "on" : ""}`} onClick={() => setDays(String(d))}>{d} days</button>
        ))}
        <button type="button" className="sa-btn" onClick={() => setStart(today)}>Start today</button>
      </div>
      {draft ? (
        <div style={{ marginTop: 14 }}>
          <p className="pl-prev">Ends on {fmtDate(sched.endDate)}. {sched.workDays} study days and {sched.mocks} mock days.</p>
          <p className="pl-prev">{sched.totalTopics} topics, about {perDay} per study day.</p>
          {first.map((d) => (
            <p key={d.n} className="pl-prev">Day {d.n} · {fmtDate(d.date)}: {d.type === "mock" ? `Mock exam ${d.mock}` : d.topicIds.length ? `${d.topicIds.length} topic(s)` : "Review day"}</p>
          ))}
        </div>
      ) : (
        <p className="pl-prev" style={{ color: "#ffc9c7", marginTop: 14 }}>Enter a valid start date and a number of days from {MIN_DAYS} to {MAX_DAYS}.</p>
      )}
      <div className="sa-row">
        <button type="button" className="sa-btn primary" style={{ flex: 1 }} disabled={!valid} onClick={() => onSave(draft)}>Save plan</button>
        <button type="button" className="sa-btn" style={{ flex: 1 }} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export function CalendarPage({ schedule, today, ctx }) {
  const statuses = schedule.days.map((d) => dayStatus(d, today, ctx));
  const count = (s) => statuses.filter((x) => x === s).length;
  useEffect(() => {
    const el = document.getElementById("pl-today");
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" });
  }, []);
  return (
    <>
      <p className="sa-sub">{count("completed")} completed · {count("missed")} missed · {count("upcoming")} upcoming</p>
      {schedule.days.map((d, i) => {
        const st = statuses[i];
        const open = d.date <= today;
        return (
          <div key={d.n} id={st === "today" ? "pl-today" : undefined} className={`sa-card pl-card ${st}`}>
            <div className="pl-row" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <b>Day {d.n} · {fmtDate(d.date)}</b>
              <span className={`pl-chip ${st}`}>{st === "completed" ? "Completed" : st === "today" ? "Today" : st === "missed" ? "Missed" : "Upcoming"}</span>
            </div>
            {d.type === "mock" ? (
              open ? <a className="pl-task" href={extraRoutes.mock(d.mock)}><span>Mock exam {d.mock}</span><span>›</span></a> : <div className="pl-task"><span>Mock exam {d.mock}</span></div>
            ) : d.topicIds.length === 0 ? (
              <div className="pl-task"><span className="sa-sub">Review day</span></div>
            ) : (
              d.topicIds.map((id) => {
                const t = ctx.topicsById[id];
                return t ? (open ? <a key={id} className="pl-task" href={routes.topic(id)}><span>{t.subject}: {t.title}</span><span>›</span></a> : <div key={id} className="pl-task"><span>{t.subject}: {t.title}</span></div>) : null;
              })
            )}
          </div>
        );
      })}
    </>
  );
}

export function ReviewPage({ review, setReview, today }) {
  const [ids] = useState(() => dueCards(review, today).map((c) => c.key));
  const [pos, setPos] = useState(0);
  const [flip, setFlip] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const cleared = useRef(false);
  const finished = pos >= ids.length;
  useEffect(() => {
    if (finished && reviewed > 0 && !cleared.current) {
      cleared.current = true;
      setReview((s) => recordClear(s, today));
    }
  }, [finished, reviewed]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = Object.values(review.cards);
  const active = all.filter((c) => c.status === "active").length;
  const mastered = all.filter((c) => c.status === "mastered").length;

  if (finished) {
    return (
      <div className="sa-card">
        <h2>{ids.length === 0 ? "No cards due today" : "All caught up"}</h2>
        <p className="sa-p">{ids.length === 0 ? "When you miss a question in a quiz, it comes back here as a card." : "You went through every card that was due. You earned a review token for today."}</p>
        <p className="sa-sub">{active} active · {mastered} mastered</p>
        <div className="sa-row"><a className="sa-btn primary" href={routes.home}>Back to subjects</a></div>
      </div>
    );
  }
  const key = ids[pos];
  const card = review.cards[key];
  const next = () => {
    setFlip(false);
    setPos((p) => p + 1);
    setReviewed((r) => r + 1);
  };
  if (!card) {
    next();
    return null;
  }
  return (
    <div className="sa-card sa-check">
      <div className="sa-ql">DID YOU KNOW · {card.subject} · {card.topic}</div>
      <p className="sa-sub">Card {pos + 1} of {ids.length} · missed {card.misses} time(s)</p>
      <div className="sa-qt" style={{ marginTop: 8 }}><Inline text={card.q} /></div>
      {card.options.map((o, i) => (
        <div key={i} className={`sa-opt ${flip && i === card.correct ? "ok" : ""}`} style={{ cursor: "default" }}>
          <span className="sa-let">{"ABCDE"[i]}</span>
          <span>{o}</span>
        </div>
      ))}
      {!flip ? (
        <div className="sa-row"><button type="button" className="sa-btn primary" style={{ flex: 1 }} onClick={() => setFlip(true)}>Show answer</button></div>
      ) : (
        <>
          <div className="sa-exp ok">
            Correct answer: {"ABCDE"[card.correct]}) {card.options[card.correct]}
            {card.chosen !== null ? ` · You chose ${"ABCDE"[card.chosen]})` : " · You left it blank"}
            {card.explain ? ` · ${card.explain}` : ""}
          </div>
          <div className="sa-row">
            <button type="button" className="sa-btn primary" style={{ flex: 1 }} onClick={() => { setReview((s) => gradeCard(s, key, true, today)); next(); }}>I know it now</button>
            <button type="button" className="sa-btn" style={{ flex: 1 }} onClick={() => { setReview((s) => gradeCard(s, key, false, today)); next(); }}>Still unsure</button>
          </div>
          <div className="sa-row">
            <button type="button" className="sa-btn" style={{ flex: 1 }} onClick={() => { setReview((s) => masterCard(s, key)); next(); }}>Mark mastered</button>
            <button type="button" className="sa-btn" style={{ flex: 1 }} onClick={() => { setReview((s) => clearCard(s, key)); next(); }}>Clear</button>
          </div>
        </>
      )}
    </div>
  );
}
