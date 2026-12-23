import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { formatUserFriendlyDbError } from '../lib/firebase';
import type { AcademicLevel } from '../lib/types';

export function ProfilePage() {
  const { profile, firebaseUser, saveProfile } = useAuth();
  const { refreshAll, notify } = useData();

  const [displayName, setDisplayName] = useState('');
  const [academicLevel, setAcademicLevel] = useState<AcademicLevel>('Undergraduate');
  const [studyGoalMinutesPerDay, setStudyGoalMinutesPerDay] = useState(60);
  const [targetRetentionPercent, setTargetRetentionPercent] = useState(75);
  const [examDate, setExamDate] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setAcademicLevel(profile.academicLevel || 'Undergraduate');
    setStudyGoalMinutesPerDay(profile.studyGoalMinutesPerDay || 60);
    setTargetRetentionPercent(profile.targetRetentionPercent || 75);
    setExamDate(profile.examDate || '');
    setBio(profile.bio || '');
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      notify('Display name cannot be empty.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveProfile({
        displayName: displayName.trim(),
        academicLevel,
        studyGoalMinutesPerDay: Number(studyGoalMinutesPerDay) || 60,
        targetRetentionPercent: Number(targetRetentionPercent) || 75,
        examDate,
        bio,
      });
      await refreshAll();
      notify('Profile and learning preferences saved.');
    } catch (err) {
      notify(formatUserFriendlyDbError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const avatarSrc =
    profile?.photoURL ||
    firebaseUser?.photoURL ||
    '/src/assets/images/avatar_student_default_1798003222228.jpg';

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Profile &amp; Settings</h2>
        <p className="text-sm text-slate-600 mt-1">
          Manage your student profile and calibrate the target retention threshold used by your planner.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="flex items-center gap-4 pb-6 border-b border-slate-100">
          <img
            src={avatarSrc}
            alt={displayName || 'Student'}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border border-slate-200 bg-slate-100"
          />
          <div>
            <p className="text-base font-semibold text-slate-900">{profile?.displayName || 'Student'}</p>
            <p className="text-sm text-slate-500">{profile?.email || firebaseUser?.email}</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Full name</label>
            <input
              type="text"
              required
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Academic level</label>
            <select
              value={academicLevel}
              onChange={(e) => setAcademicLevel(e.target.value as AcademicLevel)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="High School">High School</option>
              <option value="Undergraduate">Undergraduate</option>
              <option value="Postgraduate">Postgraduate</option>
              <option value="Self-Learner">Self-Learner</option>
              <option value="Professional">Professional</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Daily study goal (min)
            </label>
            <input
              type="number"
              min={5}
              max={720}
              value={studyGoalMinutesPerDay}
              onChange={(e) => setStudyGoalMinutesPerDay(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Target retention (%)
            </label>
            <input
              type="number"
              min={50}
              max={95}
              value={targetRetentionPercent}
              onChange={(e) => setTargetRetentionPercent(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Next exam date
            </label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Learning goal / focus</label>
          <textarea
            rows={3}
            maxLength={400}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g. Preparing for semester finals in Algorithms and Machine Learning."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save preferences
          </button>
        </div>
      </form>
    </div>
  );
}
