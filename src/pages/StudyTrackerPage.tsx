import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Edit3,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import {
  createSubject,
  createTopic,
  deleteSubjectCascade,
  deleteTopicCascade,
  logStudySession,
  updateSubject,
  updateTopicDetails,
} from '../lib/db';
import { formatUserFriendlyDbError } from '../lib/firebase';
import { getRiskLabel, getTodayDateKey, type DifficultyLevel, type TopicStatus } from '../lib/retentionModel';
import type { AccentColor, SessionType, Subject, Topic } from '../lib/types';

export function StudyTrackerPage() {
  const { firebaseUser, profile } = useAuth();
  const { subjects, topics, studySessions, refreshAll, notify } = useData();
  const navigate = useNavigate();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | DifficultyLevel>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'topics' | 'sessions'>('topics');

  // Modals
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjectForm, setSubjectForm] = useState({
    name: '',
    code: '',
    description: '',
    accentColor: 'blue' as AccentColor,
    targetMastery: 80,
  });

  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [topicForm, setTopicForm] = useState({
    subjectId: '',
    title: '',
    difficulty: 'medium' as DifficultyLevel,
    status: 'learning' as TopicStatus,
    lastStudiedAt: getTodayDateKey(),
    studyDurationMinutes: 30,
    revisionCount: 0,
    notes: '',
  });

  const [sessionModalTopic, setSessionModalTopic] = useState<Topic | null>(null);
  const [sessionForm, setSessionForm] = useState({
    sessionType: 'revision' as SessionType,
    durationMinutes: 25,
    confidenceRating: 4,
    sessionDate: getTodayDateKey(),
    notes: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'subject' | 'topic'; id: string; label: string } | null>(null);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((t) => {
      if (selectedSubjectId !== 'all' && t.subjectId !== selectedSubjectId) return false;
      if (difficultyFilter !== 'all' && t.difficulty !== difficultyFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.subjectName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [topics, selectedSubjectId, difficultyFilter, searchQuery]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studySessions.filter((s) => {
      if (selectedSubjectId !== 'all' && s.subjectId !== selectedSubjectId) return false;
      if (q && !s.topicTitle.toLowerCase().includes(q) && !s.subjectName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [studySessions, selectedSubjectId, searchQuery]);

  const openNewSubject = () => {
    setEditingSubject(null);
    setSubjectForm({ name: '', code: '', description: '', accentColor: 'blue', targetMastery: 80 });
    setSubjectModalOpen(true);
  };

  const openEditSubject = (subject: Subject) => {
    setEditingSubject(subject);
    setSubjectForm({
      name: subject.name,
      code: subject.code || '',
      description: subject.description || '',
      accentColor: subject.accentColor,
      targetMastery: subject.targetMastery,
    });
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!subjectForm.name.trim()) {
      notify('Please enter a subject name.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingSubject) {
        await updateSubject(editingSubject.id, subjectForm);
        notify(`Updated subject "${subjectForm.name.trim()}".`);
      } else {
        await createSubject(firebaseUser.uid, subjectForm);
        notify(`Added subject "${subjectForm.name.trim()}".`);
      }
      setSubjectModalOpen(false);
      await refreshAll();
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openNewTopic = () => {
    if (subjects.length === 0) {
      notify('Create a subject first before adding a topic.', 'info');
      openNewSubject();
      return;
    }
    setEditingTopic(null);
    setTopicForm({
      subjectId: selectedSubjectId !== 'all' ? selectedSubjectId : subjects[0].id,
      title: '',
      difficulty: 'medium',
      status: 'learning',
      lastStudiedAt: getTodayDateKey(),
      studyDurationMinutes: 30,
      revisionCount: 0,
      notes: '',
    });
    setTopicModalOpen(true);
  };

  const openEditTopic = (topic: Topic) => {
    setEditingTopic(topic);
    setTopicForm({
      subjectId: topic.subjectId,
      title: topic.title,
      difficulty: topic.difficulty,
      status: topic.status,
      lastStudiedAt: topic.lastStudiedAt,
      studyDurationMinutes: topic.studyDurationMinutes,
      revisionCount: topic.revisionCount,
      notes: topic.notes || '',
    });
    setTopicModalOpen(true);
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!topicForm.title.trim()) {
      notify('Please enter a topic title.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingTopic) {
        await updateTopicDetails(
          editingTopic,
          {
            title: topicForm.title,
            notes: topicForm.notes,
            difficulty: topicForm.difficulty,
            status: topicForm.status,
          },
          profile?.targetRetentionPercent ?? 75
        );
        notify(`Updated topic "${topicForm.title.trim()}".`);
      } else {
        const subject = subjects.find((s) => s.id === topicForm.subjectId);
        if (!subject) throw new Error('Selected subject was not found.');
        await createTopic(
          firebaseUser.uid,
          subject,
          {
            title: topicForm.title,
            notes: topicForm.notes,
            difficulty: topicForm.difficulty,
            lastStudiedAt: topicForm.lastStudiedAt,
            studyDurationMinutes: Number(topicForm.studyDurationMinutes) || 0,
            revisionCount: Number(topicForm.revisionCount) || 0,
          },
          profile?.targetRetentionPercent ?? 75
        );
        notify(`Added topic "${topicForm.title.trim()}" and scheduled initial review.`);
      }
      setTopicModalOpen(false);
      await refreshAll();
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openLogSession = (topic: Topic) => {
    setSessionModalTopic(topic);
    setSessionForm({
      sessionType: 'revision',
      durationMinutes: 25,
      confidenceRating: 4,
      sessionDate: getTodayDateKey(),
      notes: '',
    });
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !sessionModalTopic) return;
    setSubmitting(true);
    try {
      await logStudySession(
        firebaseUser.uid,
        sessionModalTopic,
        {
          sessionType: sessionForm.sessionType,
          durationMinutes: Number(sessionForm.durationMinutes) || 20,
          confidenceRating: Number(sessionForm.confidenceRating) || 4,
          sessionDate: sessionForm.sessionDate,
          notes: sessionForm.notes,
        },
        profile?.targetRetentionPercent ?? 75
      );
      setSessionModalTopic(null);
      await refreshAll();
      notify(`Logged ${sessionForm.sessionType} session and updated retention estimate.`);
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const executeDelete = async () => {
    if (!firebaseUser || !confirmDelete) return;
    setSubmitting(true);
    try {
      if (confirmDelete.type === 'subject') {
        await deleteSubjectCascade(firebaseUser.uid, confirmDelete.id);
        if (selectedSubjectId === confirmDelete.id) setSelectedSubjectId('all');
        notify(`Deleted subject "${confirmDelete.label}".`);
      } else {
        await deleteTopicCascade(firebaseUser.uid, confirmDelete.id);
        notify(`Deleted topic "${confirmDelete.label}".`);
      }
      setConfirmDelete(null);
      await refreshAll();
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Study Tracker</h2>
          <p className="text-sm text-slate-600 mt-1">
            Organize subjects, track study duration, log revisions, and calibrate topic difficulty.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={openNewSubject}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            New subject
          </button>
          <button
            type="button"
            onClick={openNewTopic}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add topic
          </button>
        </div>
      </div>

      {/* Subjects Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900">Your subjects</h3>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {subjects.length} total
          </span>
        </div>

        {subjects.length === 0 ? (
          <p className="text-sm text-slate-500 py-3">
            No subjects created yet. Click <span className="font-medium text-slate-700">New subject</span> to organize your courses.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedSubjectId('all')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                selectedSubjectId === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All subjects ({topics.length})
            </button>
            {subjects.map((subject) => {
              const count = topics.filter((t) => t.subjectId === subject.id).length;
              const isSelected = selectedSubjectId === subject.id;
              return (
                <div
                  key={subject.id}
                  className={`inline-flex items-center rounded-lg border transition-colors ${
                    isSelected
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectId(subject.id)}
                    className="px-3.5 py-2 text-sm font-medium whitespace-nowrap"
                  >
                    {subject.name}
                    <span className="ml-1.5 font-mono text-xs opacity-70 tabular-nums">{count}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditSubject(subject)}
                    className="p-1.5 text-slate-400 hover:text-slate-700"
                    aria-label={`Edit ${subject.name}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ type: 'subject', id: subject.id, label: subject.name })}
                    className="p-1.5 pr-2.5 text-slate-400 hover:text-rose-600"
                    aria-label={`Delete ${subject.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Filter & View Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('topics')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'topics' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Topics ({filteredTopics.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'sessions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Session log ({filteredSessions.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeTab === 'topics' && (
            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as 'all' | DifficultyLevel)}
              className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-700"
              aria-label="Filter by difficulty"
            >
              <option value="all">All difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          )}

          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topics..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 placeholder:text-slate-400"
            />
          </div>
        </div>
      </div>

      {/* Main Data Table */}
      {activeTab === 'topics' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredTopics.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm text-slate-500 mb-4">
                No topics match your current filter.
              </p>
              <button
                type="button"
                onClick={openNewTopic}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                Add a topic
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Topic</th>
                    <th className="py-3 px-4">Difficulty</th>
                    <th className="py-3 px-4 text-right">Time</th>
                    <th className="py-3 px-4 text-right">Revisions</th>
                    <th className="py-3 px-4">Last reviewed</th>
                    <th className="py-3 px-4 text-right">Est. retention</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTopics.map((topic) => {
                    const risk = getRiskLabel(topic.riskCategory);
                    return (
                      <tr key={topic.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-5 min-w-[220px]">
                          <p className="font-medium text-slate-900">{topic.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {topic.subjectName} · <span className="capitalize">{topic.status}</span>
                          </p>
                        </td>
                        <td className="py-3.5 px-4 capitalize text-slate-700">{topic.difficulty}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {topic.studyDurationMinutes}m
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {topic.revisionCount}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                          {topic.lastRevisedAt}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {topic.retentionEstimate}%
                          </span>
                          <p className={`text-xs ${risk.textColor}`}>{risk.text}</p>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openLogSession(topic)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-medium hover:bg-blue-100 transition-colors"
                              title="Log study or revision session"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              Log
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/quiz?topicId=${topic.id}`)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                              Quiz
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditTopic(topic)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                              aria-label={`Edit ${topic.title}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'topic', id: topic.id, label: topic.title })}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              aria-label={`Delete ${topic.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredSessions.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-slate-500">
              No study or revision sessions logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4">Topic</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Duration</th>
                    <th className="py-3 px-4 text-right">Confidence</th>
                    <th className="py-3 px-5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.map((ses) => (
                    <tr key={ses.id}>
                      <td className="py-3.5 px-5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {ses.sessionDate}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{ses.topicTitle}</p>
                        <p className="text-xs text-slate-500">{ses.subjectName}</p>
                      </td>
                      <td className="py-3.5 px-4 capitalize text-slate-700">{ses.sessionType}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {ses.durationMinutes}m
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {ses.confidenceRating}/5
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-600 max-w-xs truncate">
                        {ses.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Subject Modal */}
      {subjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <form
            onSubmit={handleSaveSubject}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                {editingSubject ? 'Edit subject' : 'New subject'}
              </h3>
              <button type="button" onClick={() => setSubjectModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject name *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={subjectForm.name}
                onChange={(e) => setSubjectForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Operating Systems"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Course code</label>
                <input
                  type="text"
                  maxLength={24}
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="CS-302"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Target mastery %</label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={subjectForm.targetMastery}
                  onChange={(e) => setSubjectForm((f) => ({ ...f, targetMastery: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label>
              <textarea
                rows={2}
                maxLength={400}
                value={subjectForm.description}
                onChange={(e) => setSubjectForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Optional scope or exam syllabus notes"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingSubject ? 'Save changes' : 'Create subject'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Topic Modal */}
      {topicModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <form
            onSubmit={handleSaveTopic}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                {editingTopic ? 'Edit topic' : 'Add study topic'}
              </h3>
              <button type="button" onClick={() => setTopicModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingTopic && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject *</label>
                <select
                  required
                  value={topicForm.subjectId}
                  onChange={(e) => setTopicForm((f) => ({ ...f, subjectId: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Topic title *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={topicForm.title}
                onChange={(e) => setTopicForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Dijkstra Shortest Path Algorithm"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Difficulty</label>
                <select
                  value={topicForm.difficulty}
                  onChange={(e) => setTopicForm((f) => ({ ...f, difficulty: e.target.value as DifficultyLevel }))}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              {editingTopic ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Status</label>
                  <select
                    value={topicForm.status}
                    onChange={(e) => setTopicForm((f) => ({ ...f, status: e.target.value as TopicStatus }))}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="learning">Learning</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="mastered">Mastered</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Date studied</label>
                  <input
                    type="date"
                    max={getTodayDateKey()}
                    value={topicForm.lastStudiedAt}
                    onChange={(e) => setTopicForm((f) => ({ ...f, lastStudiedAt: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              )}
            </div>

            {!editingTopic && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Study duration (min)</label>
                  <input
                    type="number"
                    min={0}
                    max={720}
                    value={topicForm.studyDurationMinutes}
                    onChange={(e) => setTopicForm((f) => ({ ...f, studyDurationMinutes: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Prior revisions</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={topicForm.revisionCount}
                    onChange={(e) => setTopicForm((f) => ({ ...f, revisionCount: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Study notes (used by AI quiz generator)</label>
              <textarea
                rows={3}
                maxLength={1200}
                value={topicForm.notes}
                onChange={(e) => setTopicForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Key definitions, formulas, or tricky concepts..."
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTopicModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingTopic ? 'Save changes' : 'Add topic'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Log Study/Revision Session Modal */}
      {sessionModalTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <form
            onSubmit={handleSaveSession}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Log session</h3>
                <p className="text-xs text-slate-500 mt-0.5">{sessionModalTopic.title}</p>
              </div>
              <button type="button" onClick={() => setSessionModalTopic(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Session type</label>
                <select
                  value={sessionForm.sessionType}
                  onChange={(e) => setSessionForm((f) => ({ ...f, sessionType: e.target.value as SessionType }))}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option value="revision">Revision</option>
                  <option value="study">Initial study</option>
                  <option value="quiz">Practice quiz</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Duration (min)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  required
                  value={sessionForm.durationMinutes}
                  onChange={(e) => setSessionForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Date</label>
                <input
                  type="date"
                  max={getTodayDateKey()}
                  value={sessionForm.sessionDate}
                  onChange={(e) => setSessionForm((f) => ({ ...f, sessionDate: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Confidence (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={sessionForm.confidenceRating}
                  onChange={(e) => setSessionForm((f) => ({ ...f, confidenceRating: Number(e.target.value) }))}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Notes</label>
              <textarea
                rows={2}
                maxLength={600}
                value={sessionForm.notes}
                onChange={(e) => setSessionForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="What clicked or still needs review?"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSessionModalTopic(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Save session
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Delete {confirmDelete.type}?
            </h3>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">
              This will permanently remove <span className="font-medium text-slate-900">{confirmDelete.label}</span>
              {confirmDelete.type === 'subject' ? ' and all of its topics, sessions, tasks, and quiz history.' : ' and its linked sessions, tasks, and quiz history.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDelete}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
