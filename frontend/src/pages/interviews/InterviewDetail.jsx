import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { interviewsApi } from '../../api/interviews';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const STATUSES = ['scheduled', 'completed', 'rescheduled', 'cancelled', 'no_show'];
const OUTCOMES = ['pending', 'next_round', 'selected', 'rejected', 'on_hold'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];

function QuestionRow({ question, onUpdate }) {
  const [improvedAnswer, setImprovedAnswer] = useState(question.improvedAnswer || '');
  const [evaluation, setEvaluation] = useState(question.evaluation || '');
  const [editing, setEditing] = useState(false);

  return (
    <li className="rounded-lg border border-slate-100 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium text-slate-800">{question.question}</p>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs capitalize text-slate-500">{question.difficulty}</span>
      </div>
      {question.category && <p className="mt-0.5 text-xs text-slate-400">{question.category}</p>}
      <p className="mt-2 text-slate-600">
        <span className="font-medium text-slate-500">Your answer: </span>
        {question.originalAnswer || '-'}
      </p>

      {!editing && (question.improvedAnswer || question.evaluation) && (
        <div className="mt-2 rounded-lg bg-emerald-50 p-2 text-emerald-800">
          {question.improvedAnswer && (
            <p>
              <span className="font-medium">Improved answer: </span>
              {question.improvedAnswer}
            </p>
          )}
          {question.evaluation && (
            <p className="mt-1">
              <span className="font-medium">Evaluation: </span>
              {question.evaluation}
            </p>
          )}
        </div>
      )}

      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea className="input" rows={2} placeholder="Improved answer" value={improvedAnswer} onChange={(e) => setImprovedAnswer(e.target.value)} />
          <textarea className="input" rows={2} placeholder="Evaluation" value={evaluation} onChange={(e) => setEvaluation(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                onUpdate({ improvedAnswer, evaluation });
                setEditing(false);
              }}
            >
              Save
            </button>
          </div>
        </div>
      ) : (
        <button className="mt-2 text-xs font-medium text-brand-600 hover:underline" onClick={() => setEditing(true)}>
          Add/edit improved answer
        </button>
      )}
    </li>
  );
}

export default function InterviewDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [newQuestion, setNewQuestion] = useState({ question: '', category: '', originalAnswer: '', difficulty: 'medium' });

  const { data, isLoading } = useQuery({ queryKey: ['interviews', id], queryFn: () => interviewsApi.get(id) });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['interviews', id] });

  const updateMutation = useMutation({
    mutationFn: (payload) => interviewsApi.update(id, payload),
    onSuccess: () => {
      toast.success('Interview updated');
      invalidate();
    },
  });

  const addQuestionMutation = useMutation({
    mutationFn: (payload) => interviewsApi.addQuestion(id, payload),
    onSuccess: () => {
      setNewQuestion({ question: '', category: '', originalAnswer: '', difficulty: 'medium' });
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateQuestionMutation = useMutation({
    mutationFn: ({ questionId, payload }) => interviewsApi.updateQuestion(questionId, payload),
    onSuccess: () => invalidate(),
  });

  if (isLoading) return <LoadingSpinner />;
  if (!data) return null;
  const { interview, questions } = data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          {interview.companyId?.name} - Round {interview.round}
        </h1>
        <p className="text-sm text-slate-500 capitalize">{interview.interviewType} interview</p>
        <Link to={`/applications/${interview.applicationId?._id || interview.applicationId}`} className="text-sm text-brand-600 hover:underline">
          View application
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-slate-700">Details</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <label className="label">Status</label>
              <select className="input" value={interview.status} onChange={(e) => updateMutation.mutate({ status: e.target.value })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Outcome</label>
              <select className="input" value={interview.outcome} onChange={(e) => updateMutation.mutate({ outcome: e.target.value })}>
                {OUTCOMES.map((o) => (
                  <option key={o} value={o}>
                    {o.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-sm text-slate-600">
            <span className="font-medium text-slate-500">When: </span>
            {new Date(interview.interviewDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
          {interview.meetingLink && (
            <p className="text-sm">
              <a href={interview.meetingLink} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                Meeting link
              </a>
            </p>
          )}
          {interview.interviewerName && (
            <p className="text-sm text-slate-600">
              {interview.interviewerName} {interview.interviewerDesignation && `- ${interview.interviewerDesignation}`}
            </p>
          )}
          <div>
            <label className="label">Feedback</label>
            <textarea
              className="input"
              rows={3}
              defaultValue={interview.feedback}
              onBlur={(e) => {
                if (e.target.value !== interview.feedback) updateMutation.mutate({ feedback: e.target.value });
              }}
            />
          </div>
        </div>

        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Add a question</h2>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              addQuestionMutation.mutate(newQuestion);
            }}
          >
            <input className="input" placeholder="Question" value={newQuestion.question} onChange={(e) => setNewQuestion({ ...newQuestion, question: e.target.value })} required />
            <div className="grid grid-cols-2 gap-2">
              <input className="input" placeholder="Category (e.g. Node.js)" value={newQuestion.category} onChange={(e) => setNewQuestion({ ...newQuestion, category: e.target.value })} />
              <select className="input" value={newQuestion.difficulty} onChange={(e) => setNewQuestion({ ...newQuestion, difficulty: e.target.value })}>
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <textarea className="input" rows={2} placeholder="Your answer, as you remember it" value={newQuestion.originalAnswer} onChange={(e) => setNewQuestion({ ...newQuestion, originalAnswer: e.target.value })} />
            <div className="flex justify-end">
              <button type="submit" className="btn-primary" disabled={addQuestionMutation.isPending}>
                Add question
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Question bank ({questions.length})</h2>
        {questions.length === 0 && <p className="text-sm text-slate-400">No questions recorded yet.</p>}
        <ul className="space-y-3">
          {questions.map((q) => (
            <QuestionRow key={q._id} question={q} onUpdate={(payload) => updateQuestionMutation.mutate({ questionId: q._id, payload })} />
          ))}
        </ul>
      </div>
    </div>
  );
}
