// StudyApp.jsx - subjects, topic list, vertical topic roadmap, section notes, quizzes and account.
import React, { useEffect, useState } from "react";
import { formatDateTime, loadGateState, parseDate } from "../gateStorage.js";
import { ALL_SUBJECTS, COMPULSORY, TOPICS, loadStudy, saveStudy } from "./data.js";
import { BASE_CSS, Block } from "./blocks.jsx";
import Quiz, { QUIZ_CSS } from "./Quiz.jsx";
import { runtime } from "./runtime.js";
import { CalendarPage, CountdownCard, PLAN_CSS, PlanSetup, ReviewPage, TodayCard } from "./Screens2.jsx";
import { addMissed, dueCards, loadReview, saveReview } from "./review.js";
import { loadMocks, mockQuestions, recordMock, sanitizeMockSettings, saveMocks, tokensEarned } from "./mock.js";
import { buildSchedule, dateKey, extraRoutes, fmtDate, loadPlan, parseExtraRoute, savePlan, topicDateOpen, topicOpenDate } from "./plan.js";
import {
  PASS_MARK,
  effectiveSettings,
  itemRoute,
  itemStates,
  loadProgress,
  nextRouteAfter,
  parseStudyRoute,
  playableTopics,
  previousPlayable,
  recordDiagnostic,
  recordMastery,
  recordSection,
  routes,
  saveProgress,
  topicComplete,
  topicItems,
  topicUnlocked,
} from "./progress.js";

const go = (hash) => {
  window.location.hash = hash;
};

function gateAllows() {
  try {
    const g = loadGateState();
    const exp = parseDate(g.activation && g.activation.expiresAt);
    return !g.locked && g.tokens > 0 && !(exp !== null && Date.now() >= exp);
  } catch (_) {
    return false;
  }
}

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
}

function useSaved(load, save) {
  const [value, setValue] = useState(load);
  useEffect(() => {
    save(value);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return [value, setValue];
}

const CSS = `${BASE_CSS}${QUIZ_CSS}${PLAN_CSS}
.sa-badge.done{background:#12351f;color:#7fe0ab}
.sa-top-r{margin-left:auto}
`;

const topicById = (id) => TOPICS.find((t) => t.id === id) || null;

/* ------------------------------ pieces ----------------------------- */

function TopBar({ title, back, backLabel, right }) {
  return (
    <div className="sa-top">
      <a className="sa-back" href={back}>‹ {backLabel || "Back"}</a>
      <h1 className="sa-title">{title}</h1>
      {right && <span className="sa-top-r">{right}</span>}
    </div>
  );
}

function Message({ title, text, link, linkLabel }) {
  return (
    <div className="sa-card">
      <h2>{title}</h2>
      <p className="sa-p">{text}</p>
      <a className="sa-btn primary" href={link}>{linkLabel}</a>
    </div>
  );
}

function Chip({ label, state }) {
  return <span className={`sa-chip ${state === "done" ? "on" : state === "now" ? "cur" : ""}`}>{label}</span>;
}

/* ------------------------------ screens ---------------------------- */

function Picker({ study, setStudy }) {
  const [picked, setPicked] = useState(() => study.subjects.filter((s) => s !== COMPULSORY));
  const toggle = (s) => setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : p.length < 3 ? [...p, s] : p));
  const save = () => {
    if (picked.length !== 3) return;
    setStudy((s) => ({ ...s, subjects: [COMPULSORY, ...picked] }));
    go(routes.home);
  };
  return (
    <>
      <TopBar title="Choose your subjects" back={routes.account} backLabel="Account" />
      <div className="sa-card">
        <p className="sa-p">English Language is compulsory. Choose <b>3 more</b> subjects for your UTME combination.</p>
        <div className="sa-grid">
          <button type="button" className="sa-pick on" disabled>{COMPULSORY} (compulsory)</button>
          {ALL_SUBJECTS.map((s) => (
            <button key={s} type="button" className={`sa-pick ${picked.includes(s) ? "on" : ""}`} onClick={() => toggle(s)}>{s}</button>
          ))}
        </div>
        <p className="sa-sub" style={{ marginTop: 12 }}>{picked.length} of 3 chosen</p>
        <div className="sa-row">
          <button type="button" className="sa-btn primary" style={{ flex: 1 }} disabled={picked.length !== 3} onClick={save}>Save my subjects</button>
        </div>
      </div>
    </>
  );
}

function Home({ study, progress, plan, schedule, today, mocks, review, ctx }) {
  const due = dueCards(review, today).length;
  return (
    <>
      <TopBar title="JET Study" back={routes.account} backLabel="Account" />
      {plan ? (
        <CountdownCard plan={plan} />
      ) : (
        <div className="sa-card">
          <h2>Set your study plan</h2>
          <p className="sa-p">Choose a start date and how many days you have. JET spreads your topics over those days.</p>
          <a className="sa-btn primary" href={extraRoutes.plan}>Set up my plan</a>
        </div>
      )}
      {plan && schedule && <TodayCard plan={plan} schedule={schedule} today={today} ctx={ctx} />}
      <div className="sa-row" style={{ marginTop: 0 }}>
        <a className="sa-btn" href={extraRoutes.calendar}>Calendar</a>
        <a className="sa-btn" href={extraRoutes.review}>{due ? `Review (${due})` : "Review"}</a>
        <a className="sa-btn" href={extraRoutes.plan}>{plan ? "Edit plan" : "Plan"}</a>
      </div>
      <p className="sa-sub">Reward tokens earned: {tokensEarned(progress, mocks, review)}</p>
      <p className="sa-sub">Your subjects</p>
      {study.subjects.map((s) => {
        const list = playableTopics(s, TOPICS);
        const done = list.filter((t) => topicComplete(t, progress)).length;
        return (
          <a key={s} className="sa-topic" href={routes.hub(s)}>
            <div className="sa-tmain">
              <div className="sa-tname">{s}</div>
              <p className="sa-sub">{list.length === 0 ? "No topics uploaded yet" : `${done} of ${list.length} topics done`}</p>
            </div>
            <span className="sa-back">›</span>
          </a>
        );
      })}
    </>
  );
}

function Hub({ subject, progress, schedule, today }) {
  const list = TOPICS.filter((t) => t.subject === subject).sort((a, b) => a.order - b.order);
  const play = playableTopics(subject, TOPICS);
  const done = play.filter((t) => topicComplete(t, progress)).length;
  return (
    <>
      <TopBar title={subject} back={routes.home} backLabel="Subjects" />
      {play.length > 0 && <p className="sa-sub">{done} of {play.length} topics done</p>}
      {list.length === 0 && <div className="sa-card"><p className="sa-p">No topics have been uploaded for {subject} yet. Check back soon.</p></div>}
      {list.map((t) => {
        const items = topicItems(t);
        const playable = items.length > 0;
        const dateOk = !schedule || topicDateOpen(schedule, t.id, today);
        const open = playable && topicUnlocked(t, progress, TOPICS) && dateOk;
        const complete = playable && topicComplete(t, progress);
        const prev = previousPlayable(t, TOPICS);
        const tp = progress.topics[t.id] || { diag: null, sections: {}, mastery: {} };
        const secs = items.filter((i) => i.kind === "section");
        const secDone = secs.filter((i) => tp.sections && tp.sections[i.id]).length;
        const inner = (
          <>
            <div className="sa-badge">{t.order}</div>
            <div className="sa-tmain">
              <div className="sa-tname">{t.title}</div>
              <p className="sa-sub">{!playable ? "Content coming soon" : open ? `${secs.length} sections` : !dateOk ? `Opens ${fmtDate(topicOpenDate(schedule, t.id))}` : prev ? `Finish ${prev.title} first` : "Locked"}</p>
              {playable && (
                <div className="sa-chips">
                  {items.some((i) => i.kind === "diag") && <Chip label="Diagnostic" state={tp.diag && tp.diag.done ? "done" : ""} />}
                  {secs.length > 0 && <Chip label="Summary" state={secDone === secs.length ? "done" : secDone > 0 ? "now" : ""} />}
                  {items.some((i) => i.kind === "mastery") && <Chip label="Mastery" state={tp.mastery && tp.mastery.passed ? "done" : ""} />}
                </div>
              )}
            </div>
            <span className={`sa-state ${complete ? "done" : open ? "free" : ""}`}>{complete ? "Done" : open ? "Open" : "Locked"}</span>
          </>
        );
        return open ? <a key={t.id} className="sa-topic" href={routes.topic(t.id)}>{inner}</a> : <div key={t.id} className="sa-topic locked">{inner}</div>;
      })}
    </>
  );
}

function TopicPage({ topic, progress }) {
  const states = itemStates(topic, progress);
  const tp = progress.topics[topic.id] || { diag: null, mastery: { attempts: [], best: 0 } };
  const doneCount = states.filter((s) => s.done).length;
  const subline = (item, done) => {
    if (item.kind === "diag") return tp.diag && tp.diag.done ? `Your score: ${tp.diag.pct}%` : "Mock-style quiz to see where you stand";
    if (item.kind === "mastery") return tp.mastery && tp.mastery.attempts.length ? `Best score: ${tp.mastery.best}% · pass mark ${PASS_MARK}%` : `Pass mark ${PASS_MARK}% to open the next topic`;
    return done ? "Completed" : "Notes";
  };
  return (
    <>
      <TopBar title={topic.title} back={routes.hub(topic.subject)} backLabel="Topics" />
      <p className="sa-sub">{doneCount} of {states.length} done</p>
      {states.map(({ item, done, unlocked }, i) => {
        const inner = (
          <>
            <div className={`sa-badge ${done ? "done" : ""}`}>{done ? "✓" : i + 1}</div>
            <div className="sa-tmain">
              <div className="sa-tname">{item.title}</div>
              <p className="sa-sub">{subline(item, done)}</p>
            </div>
            <span className={`sa-state ${done ? "done" : unlocked ? "free" : ""}`}>{done ? "Done" : unlocked ? "Open" : "Locked"}</span>
          </>
        );
        return unlocked ? <a key={item.key} className="sa-topic" href={itemRoute(topic, item)}>{inner}</a> : <div key={item.key} className="sa-topic locked">{inner}</div>;
      })}
    </>
  );
}

function SectionPage({ topic, sectionId, progress, setProgress }) {
  const key = `s:${sectionId}`;
  const state = itemStates(topic, progress).find((s) => s.item.key === key);
  const section = (topic.sections || []).find((s) => s.id === sectionId);
  if (!state || !section) return <Message title="Section not found" text="This section is not available." link={routes.topic(topic.id)} linkLabel="Back to topic" />;
  if (!state.unlocked) return <Message title="This section is locked" text="Finish the part before it first." link={routes.topic(topic.id)} linkLabel="Back to topic" />;
  const next = nextRouteAfter(topic, key);
  const finish = () => {
    setProgress((p) => recordSection(p, topic.id, sectionId));
    go(next);
  };
  return (
    <>
      <TopBar title={topic.title} back={routes.topic(topic.id)} backLabel="Topic" />
      <div className="sa-card">
        <h2>{section.title}</h2>
        {(section.blocks || []).map((b, i) => <Block key={`${section.id}-${i}`} b={b} />)}
      </div>
      <div className="sa-bar">
        <div className="sa-bar-in">
          <a className="sa-btn" href={routes.topic(topic.id)}>‹ Topic</a>
          <button type="button" className="sa-btn primary" style={{ flex: 1 }} onClick={finish}>{state.done ? "Next ›" : "Done · Next ›"}</button>
        </div>
      </div>
    </>
  );
}

function QuizPage({ topic, kind, progress, setProgress, setReview, today }) {
  const [attempt, setAttempt] = useState(0);
  const state = itemStates(topic, progress).find((s) => s.item.kind === kind);
  if (!state) return <Message title="Quiz not found" text="This quiz is not available." link={routes.topic(topic.id)} linkLabel="Back to topic" />;
  if (!state.unlocked) return <Message title="This quiz is locked" text="Finish the part before it first." link={routes.topic(topic.id)} linkLabel="Back to topic" />;
  const questions = kind === "diag" ? topic.diagnostic : topic.mastery;
  const settings = effectiveSettings(topic, runtime.settings);
  const onFinish = (r) => {
    setProgress((p) => (kind === "diag" ? recordDiagnostic(p, topic.id, r) : recordMastery(p, topic.id, r)));
    setReview((s) => addMissed(s, topic, questions, r.missed, today));
  };
  return (
    <>
      <TopBar title={kind === "diag" ? "Diagnostic quiz" : "Mastery quiz"} back={routes.topic(topic.id)} backLabel="Topic" />
      <Quiz
        key={`${topic.id}-${kind}-${attempt}`}
        questions={questions}
        settings={settings}
        passMark={kind === "mastery" ? PASS_MARK : null}
        onFinish={onFinish}
        onBack={() => go(routes.topic(topic.id))}
        onRetry={() => setAttempt((a) => a + 1)}
      />
    </>
  );
}

function MockPage({ n, schedule, today, study, mocks, setMocks, setReview }) {
  const [attempt, setAttempt] = useState(0);
  const day = schedule ? schedule.days.find((d) => d.type === "mock" && d.mock === n) : null;
  if (!day) return <Message title="Mock not found" text="Set up your plan to see your mock exams." link={extraRoutes.plan} linkLabel="Open plan" />;
  if (day.date > today) return <Message title="Not open yet" text={`This mock opens on ${fmtDate(day.date)}.`} link={extraRoutes.calendar} linkLabel="Open calendar" />;
  const cfg = sanitizeMockSettings(runtime.settings && runtime.settings.mock);
  const questions = mockQuestions(schedule, day, TOPICS, study.subjects, cfg);
  if (!questions.length) return <Message title="No questions yet" text="Mock questions come from the quizzes in your topics. Update your lessons first." link={routes.home} linkLabel="Back to subjects" />;
  const minutes = cfg.minutes || Math.max(5, questions.length);
  const best = mocks.mocks[n];
  const onFinish = (r) => {
    setMocks((m) => recordMock(m, n, r, cfg.passPct));
    setReview((s) => addMissed(s, { id: "mock", title: "Mock exam", subject: "Mock" }, questions, r.missed, today));
  };
  return (
    <>
      <TopBar title={`Mock exam ${n}`} back={routes.home} backLabel="Subjects" />
      {best && best.attempts.length > 0 && <p className="sa-sub">Best so far: {best.best}% · {best.passed ? "passed" : `pass mark ${cfg.passPct}%`}</p>}
      <Quiz
        key={`mock-${n}-${attempt}`}
        questions={questions}
        settings={{ timer: { mode: "set", minutes }, feedback: "after" }}
        passMark={cfg.passPct}
        onFinish={onFinish}
        onBack={() => go(routes.home)}
        onRetry={() => setAttempt((a) => a + 1)}
      />
    </>
  );
}

function Account() {
  const g = loadGateState();
  const a = g.activation;
  return (
    <>
      <TopBar title="Account" back={routes.home} backLabel="Subjects" />
      <div className="sa-card">
        <h2>Your plan</h2>
        <p className="sa-p">Plan: {(a && a.plan) || "None"}</p>
        <p className="sa-p">Cohort: {(a && a.cohort) || "None"}</p>
        <p className="sa-p">Activated: {formatDateTime(a && a.activatedAt)}</p>
        <p className="sa-p">Expires: {formatDateTime(a && a.expiresAt)}</p>
        <p className="sa-p">Tokens: {g.tokens}</p>
        <p className="sa-p">Verified online: {a && a.verified ? "Yes" : "Not yet. Open Activation and sync."}</p>
        <div className="sa-row">
          <a className="sa-btn primary" href="#/gate">Activation and sync</a>
          <a className="sa-btn" href={routes.subjects}>Change subjects</a>
        </div>
      </div>
    </>
  );
}

/* ------------------------------- main ------------------------------ */

export default function StudyApp() {
  const hash = useHash();
  const [study, setStudy] = useSaved(loadStudy, saveStudy);
  const [progress, setProgress] = useSaved(loadProgress, saveProgress);
  const [plan, setPlan] = useSaved(loadPlan, savePlan);
  const [review, setReview] = useSaved(loadReview, saveReview);
  const [mocks, setMocks] = useSaved(loadMocks, saveMocks);
  const [allowed] = useState(gateAllows);
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000); // keeps "today" fresh after midnight
    return () => clearInterval(id);
  }, []);
  const today = dateKey(new Date());
  const route = parseExtraRoute(hash) || parseStudyRoute(hash);
  const ready = study.subjects.length === 4;
  const schedule = plan && ready ? buildSchedule(plan, TOPICS, study.subjects) : null;
  const ctx = { topicsById: Object.fromEntries(TOPICS.map((t) => [t.id, t])), progress, mocks };

  let body;
  if (!allowed) {
    body = <Message title="Activate to start studying" text="Study access is locked or has no tokens. Go to Activation and enter your code." link="#/gate" linkLabel="Go to Activation" />;
  } else if (route.view === "account") {
    body = <Account />;
  } else if (!ready || route.view === "subjects") {
    body = <Picker study={study} setStudy={setStudy} />;
  } else if (route.view === "plan") {
    body = (
      <>
        <TopBar title="Study plan" back={routes.home} backLabel="Subjects" />
        <PlanSetup plan={plan} topics={TOPICS} subjects={study.subjects} today={today} onSave={(p) => { setPlan(p); go(routes.home); }} onCancel={() => go(routes.home)} />
      </>
    );
  } else if (route.view === "calendar") {
    body = (
      <>
        <TopBar title="Calendar" back={routes.home} backLabel="Subjects" />
        {schedule ? <CalendarPage schedule={schedule} today={today} ctx={ctx} /> : <Message title="No plan yet" text="Set up your plan to see your calendar." link={extraRoutes.plan} linkLabel="Set up my plan" />}
      </>
    );
  } else if (route.view === "review") {
    body = (
      <>
        <TopBar title="Review cards" back={routes.home} backLabel="Subjects" />
        <ReviewPage review={review} setReview={setReview} today={today} />
      </>
    );
  } else if (route.view === "mock") {
    body = <MockPage n={route.mock} schedule={schedule} today={today} study={study} mocks={mocks} setMocks={setMocks} setReview={setReview} />;
  } else if (route.view === "hub" && study.subjects.includes(route.subject)) {
    body = <Hub subject={route.subject} progress={progress} schedule={schedule} today={today} />;
  } else if (["topic", "diag", "section", "mastery"].includes(route.view)) {
    const topic = topicById(route.topicId);
    if (!topic || topicItems(topic).length === 0) {
      body = <Message title="Topic not found" text="This topic is not available yet." link={routes.home} linkLabel="Back to subjects" />;
    } else if (schedule && !topicDateOpen(schedule, topic.id, today)) {
      body = <Message title="Not open yet" text={`This topic opens on ${fmtDate(topicOpenDate(schedule, topic.id))}.`} link={routes.hub(topic.subject)} linkLabel="Back to topics" />;
    } else if (!topicUnlocked(topic, progress, TOPICS)) {
      const prev = previousPlayable(topic, TOPICS);
      body = <Message title="This topic is locked" text={prev ? `Finish ${prev.title} first to open ${topic.title}.` : "This topic is not open yet."} link={routes.hub(topic.subject)} linkLabel="Back to topics" />;
    } else if (route.view === "topic") {
      body = <TopicPage topic={topic} progress={progress} />;
    } else if (route.view === "section") {
      body = <SectionPage topic={topic} sectionId={route.sectionId} progress={progress} setProgress={setProgress} />;
    } else {
      body = <QuizPage topic={topic} kind={route.view === "diag" ? "diag" : "mastery"} progress={progress} setProgress={setProgress} setReview={setReview} today={today} />;
    }
  } else {
    body = <Home study={study} progress={progress} plan={plan} schedule={schedule} today={today} mocks={mocks} review={review} ctx={ctx} />;
  }

  return (
    <div className="sa">
      <style>{CSS}</style>
      <div className="sa-wrap">{body}</div>
    </div>
  );
}
