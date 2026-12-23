import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, BrainCircuit, CalendarClock, GraduationCap, BarChart3 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LandingPage() {
  const { firebaseUser } = useAuth();
  const navigate = useNavigate();

  const ctaTarget = firebaseUser ? '/dashboard' : '/register';
  const ctaLabel = firebaseUser ? 'Open dashboard' : 'Get started';

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: exactly 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Smart Learn
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#predictor" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Predictor
            </a>
            <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <Link to="/login" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Sign in
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(ctaTarget)}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              {ctaLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <section className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-[1240px] mx-auto px-6 py-16 lg:py-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="text-sm font-medium text-violet-700 mb-3">
                Knowledge Retention &amp; Revision Platform
              </p>
              <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] mb-5">
                Know what you are about to forget before exam day.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed mb-8 max-w-lg">
                Smart Learn analyzes your study history, quiz scores, topic difficulty, and revision gaps to estimate retention risk, schedule timely reviews, and generate topic-specific quizzes with clear explanations.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to={ctaTarget}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  {firebaseUser ? 'Go to dashboard' : 'Start tracking free'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#predictor"
                  className="text-sm font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-600 transition-colors whitespace-nowrap"
                >
                  See how estimates work
                </a>
              </div>
              <p className="text-xs text-slate-500 mt-5">
                Retention figures are spaced-repetition estimates derived from your logged activity, not clinical memory measurements.
              </p>
            </div>

            <div className="lg:col-span-7 flex">
              <div className="w-full rounded-xl overflow-hidden border border-slate-200 bg-gradient-to-br from-blue-50 to-violet-50">
                <img
                  src="/src/assets/images/hero_smart_learn_1798003221624.jpg"
                  alt="Modern study desk with notebook and retention curve dashboard"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover min-h-[300px] lg:min-h-[420px]"
                />
              </div>
            </div>
          </div>

          {/* 4-column quantitative overview strip below hero split */}
          <div className="mt-14 pt-10 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">5</p>
              <p className="text-sm text-slate-600 mt-1">Integrated learning modules</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">3 tiers</p>
              <p className="text-sm text-slate-600 mt-1">High, Medium, and Low retention risk</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">3–10</p>
              <p className="text-sm text-slate-600 mt-1">Adaptive quiz questions per topic</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">PDF</p>
              <p className="text-sm text-slate-600 mt-1">Downloadable progress reports</p>
            </div>
          </div>
        </div>
      </section>

      {/* Predictor Spotlight Section */}
      <section id="predictor" className="max-w-[1240px] mx-auto px-6 py-20 lg:py-24">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 mb-3">
            Built around how memory actually decays
          </h2>
          <p className="text-base text-slate-600 leading-relaxed">
            Instead of re-reading every chapter blindly, focus your study hours on the concepts approaching their forgetting threshold.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col">
            <div className="aspect-[16/10] bg-gradient-to-br from-blue-50 to-violet-50 overflow-hidden">
              <img
                src="/src/assets/images/feature_retention_curve_1798003221829.jpg"
                alt="Layered translucent forgetting curve illustration showing spaced repetition stability"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1">
              <p className="text-xs font-medium text-blue-700 mb-2">
                Retention Predictor · Ebbinghaus + SM-2 Stability Model
              </p>
              <h3 className="text-xl font-semibold text-slate-900 mb-2">
                Transparent forgetting-curve estimates
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every topic computes an estimated stability score from its difficulty rating, study duration, completed revisions, and recent quiz accuracy. When predicted recall drops below your target threshold, Smart Learn explains why and recommends the exact next review window.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col">
            <div className="aspect-[4/3] bg-gradient-to-br from-slate-100 to-violet-50 overflow-hidden">
              <img
                src="/src/assets/images/feature_adaptive_quiz_1798003221893.jpg"
                alt="Structured index cards with blue and soft purple tabs representing active recall quizzes"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1">
              <p className="text-xs font-medium text-violet-700 mb-2">
                AI Quiz Generator · Active Recall
              </p>
              <h3 className="text-xl font-semibold text-slate-900 mb-2">
                Diagnostic quizzes from your own topics
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Select any subject and topic to generate four-option multiple-choice quizzes at Easy, Medium, or Hard difficulty. Scores are graded automatically with clear explanations and immediately feed back into your revision planner.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="capabilities" className="bg-slate-50 border-y border-slate-200">
        <div className="max-w-[1240px] mx-auto px-6 py-20 lg:py-24">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 mb-3">
              One workspace for tracking, planning, and testing
            </h2>
            <p className="text-base text-slate-600">
              Every module reads from the same student record so logging a session, completing a revision, or finishing a quiz updates your analytics immediately.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-12">
            {[
              {
                icon: BookOpen,
                title: 'Study Tracker',
                desc: 'Organize subjects and topics, record study duration, confidence levels, revision dates, and topic difficulty in one structured log.',
              },
              {
                icon: BrainCircuit,
                title: 'Knowledge Retention Predictor',
                desc: 'Compare current decay trajectories against post-revision stability curves and inspect the exact drivers behind each risk tier.',
              },
              {
                icon: CalendarClock,
                title: 'Personalized Revision Planner',
                desc: 'Surface overdue and upcoming tasks prioritized by forgetting risk. Mark sessions complete to schedule the next spaced interval.',
              },
              {
                icon: GraduationCap,
                title: 'AI Quiz Generator & Evaluator',
                desc: 'Generate topic-specific MCQs using your study notes, review detailed explanations, request deeper tutoring, and keep permanent quiz history.',
              },
              {
                icon: BarChart3,
                title: 'Learning Analytics & PDF Reports',
                desc: 'Monitor retention trends, quiz improvement, subject-wise mastery, and weekly study time, then export clean downloadable PDF reports.',
              },
              {
                icon: ArrowRight,
                title: 'AI Study Recommendations',
                desc: 'Generate targeted action plans based on your weakest topics, overdue backlog, and daily study time goals.',
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="pt-5 border-t border-slate-300">
                <Icon className="w-5 h-5 text-blue-600 mb-3" />
                <h3 className="text-base font-semibold text-slate-900 mb-2">{title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Numbered Learner Journey */}
      <section id="workflow" className="max-w-[1240px] mx-auto px-6 py-20 lg:py-24">
        <div className="grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-4">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 mb-3">
              How Smart Learn fits your study week
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              A repeatable loop designed for semester exams, certifications, and self-directed technical study.
            </p>
            <Link
              to={ctaTarget}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              {firebaseUser ? 'Open workspace' : 'Create your account'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="lg:col-span-8 divide-y divide-slate-200 border-y border-slate-200">
            {[
              ['01.', 'Add subjects and study topics', 'Record what you studied, how long you spent, and rate topic difficulty honestly.'],
              ['02.', 'Review retention risk estimates', 'Smart Learn calculates stability in days and flags High, Medium, and Low retention topics.'],
              ['03.', 'Follow your revision queue', 'Tackle overdue and today tasks first. Completing a review automatically shifts the next interval further out.'],
              ['04.', 'Verify recall with AI quizzes', 'Low quiz scores pull revision dates closer and add targeted reminders; high scores extend intervals.'],
              ['05.', 'Monitor progress and export reports', 'Track subject-wise improvement and download PDF performance summaries before exams or check-ins.'],
            ].map(([num, title, desc]) => (
              <div key={num} className="py-5 grid sm:grid-cols-12 gap-2 sm:gap-6 items-baseline">
                <span className="sm:col-span-1 font-mono text-sm font-medium text-violet-700 tabular-nums">
                  {num}
                </span>
                <h3 className="sm:col-span-4 text-base font-semibold text-slate-900">
                  {title}
                </h3>
                <p className="sm:col-span-7 text-sm text-slate-600 leading-relaxed">
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1240px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-slate-900">Smart Learn</span>
            <span aria-hidden="true">·</span>
            <span>Personalized Knowledge Retention &amp; Learning Predictor</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-slate-900 transition-colors">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-slate-900 transition-colors">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
