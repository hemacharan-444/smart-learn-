import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { getTodayDateKey } from '../lib/retentionModel';

export function ReportsPage() {
  const { profile, firebaseUser } = useAuth();
  const { subjects, topics, revisionTasks, quizAttempts, stats, notify } = useData();
  const [exporting, setExporting] = useState(false);

  const studentName = profile?.displayName || firebaseUser?.displayName || 'Student';
  const today = getTodayDateKey();

  const handleDownloadPdf = () => {
    setExporting(true);
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });

      // Header band
      doc.setFillColor(37, 99, 235);
      doc.rect(0, 0, 595.28, 76, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(20);
      doc.text('Smart Learn — Performance Report', 40, 38);
      doc.setFontSize(10);
      doc.text(`${studentName} · ${profile?.academicLevel ?? 'Student'} · Generated ${today}`, 40, 56);

      // Summary section
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(13);
      doc.text('Overview Metrics', 40, 108);

      autoTable(doc, {
        startY: 118,
        theme: 'grid',
        headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
        body: [
          ['Total Subjects', String(stats.totalSubjects), 'Total Topics Studied', String(stats.totalTopics)],
          [
            'Est. Avg. Retention',
            `${stats.avgRetention}%`,
            'Average Quiz Score',
            stats.avgQuizScore !== null ? `${stats.avgQuizScore}%` : 'No quizzes yet',
          ],
          [
            'Revisions Completed',
            String(stats.completedRevisionsCount),
            'Revisions Pending',
            String(stats.pendingRevisionsCount),
          ],
          [
            'High-Risk Topics',
            String(stats.highRiskCount),
            'Cumulative Study Time',
            `${Math.round((stats.totalStudyMinutes / 60) * 10) / 10} hrs`,
          ],
        ],
      });

      const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 240;

      // Topics retention table
      doc.setFontSize(13);
      doc.text('Topic Retention Estimates', 40, afterSummaryY + 28);
      autoTable(doc, {
        startY: afterSummaryY + 38,
        head: [['Topic', 'Subject', 'Diff.', 'Rev.', 'Est. Recall', 'Risk', 'Next Due']],
        headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontSize: 9 },
        bodyStyles: { fontSize: 8.5 },
        body: topics.map((t) => [
          t.title,
          t.subjectName,
          t.difficulty,
          String(t.revisionCount),
          `${t.retentionEstimate}%`,
          t.riskCategory,
          t.nextRevisionDueAt,
        ]),
      });

      const afterTopicsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 420;

      // Quiz attempts table (new page if near bottom)
      if (quizAttempts.length > 0) {
        const startY = afterTopicsY > 640 ? 48 : afterTopicsY + 28;
        if (afterTopicsY > 640) doc.addPage();
        doc.setFontSize(13);
        doc.text('Recent Quiz Evaluations', 40, startY);
        autoTable(doc, {
          startY: startY + 10,
          head: [['Topic', 'Subject', 'Difficulty', 'Correct', 'Score']],
          headStyles: { fillColor: [124, 58, 237], textColor: [255, 255, 255], fontSize: 9 },
          bodyStyles: { fontSize: 8.5 },
          body: quizAttempts.slice(0, 20).map((q) => [
            q.topicTitle,
            q.subjectName,
            q.difficulty,
            `${q.correctAnswers}/${q.totalQuestions}`,
            `${q.scorePercent}%`,
          ]),
        });
      }

      // Disclaimer footer on last page
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Note: Retention percentages are spaced-repetition model estimates based on logged activity, not clinical measurements of memory.',
        40,
        805
      );

      doc.save(`smart-learn-report-${today}.pdf`);
      notify('Performance report PDF downloaded.');
    } catch (err) {
      console.error('PDF export error:', err);
      notify('Could not generate PDF report.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Performance Reports</h2>
          <p className="text-sm text-slate-600 mt-1">
            Review a consolidated snapshot of progress, revisions, and quiz history, or export as PDF.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Download PDF report
        </button>
      </div>

      {/* Report Preview Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 sm:px-8 py-6 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-700">Smart Learn Summary Report</p>
            <h3 className="text-xl font-bold text-slate-900 mt-1">{studentName}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {profile?.academicLevel ?? 'Undergraduate'} · Target retention {profile?.targetRetentionPercent ?? 75}% · Generated {today}
            </p>
          </div>
          <div className="flex items-center gap-6 text-right">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {topics.length > 0 ? `${stats.avgRetention}%` : '—'}
              </p>
              <p className="text-xs text-slate-500">Est. recall</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {stats.avgQuizScore !== null ? `${stats.avgQuizScore}%` : '—'}
              </p>
              <p className="text-xs text-slate-500">Avg. quiz</p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-8">
          {/* Revision Progress Summary */}
          <div className="grid sm:grid-cols-3 gap-6 pb-6 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Subjects tracked</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {subjects.length} subjects · {topics.length} topics
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Revision progress</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {stats.completedRevisionsCount} done · {stats.pendingRevisionsCount} pending
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Quiz assessments</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {quizAttempts.length} completed
              </p>
            </div>
          </div>

          {/* Topic Retention Breakdown Table */}
          <div>
            <h4 className="text-sm font-semibold text-slate-900 mb-3">
              Topic retention estimates ({topics.length})
            </h4>
            {topics.length === 0 ? (
              <p className="text-sm text-slate-500">No topics logged yet.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Topic</th>
                      <th className="py-2.5 px-4">Subject</th>
                      <th className="py-2.5 px-4">Difficulty</th>
                      <th className="py-2.5 px-4 text-right">Est. retention</th>
                      <th className="py-2.5 px-4">Risk</th>
                      <th className="py-2.5 px-4">Next due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {topics.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{t.title}</td>
                        <td className="py-2.5 px-4 text-slate-600">{t.subjectName}</td>
                        <td className="py-2.5 px-4 capitalize text-slate-600">{t.difficulty}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {t.retentionEstimate}%
                        </td>
                        <td className="py-2.5 px-4 text-xs font-medium">
                          <span
                            className={
                              t.riskCategory === 'High'
                                ? 'text-rose-700'
                                : t.riskCategory === 'Medium'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }
                          >
                            {t.riskCategory}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                          {t.nextRevisionDueAt}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pending vs Completed Tasks Snapshot */}
          <div>
            <h4 className="text-sm font-semibold text-slate-900 mb-3">
              Recent revision tasks ({revisionTasks.length})
            </h4>
            {revisionTasks.length === 0 ? (
              <p className="text-sm text-slate-500">No revision tasks scheduled yet.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Topic</th>
                      <th className="py-2.5 px-4">Due date</th>
                      <th className="py-2.5 px-4">Priority</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {revisionTasks.slice(0, 10).map((task) => (
                      <tr key={task.id}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{task.topicTitle}</td>
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                          {task.dueDate}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{task.priority}</td>
                        <td className="py-2.5 px-4 capitalize text-slate-700">{task.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
