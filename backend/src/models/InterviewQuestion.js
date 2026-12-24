const mongoose = require('mongoose');
const { QUESTION_DIFFICULTY } = require('../utils/constants');

const interviewQuestionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    interviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true },
    question: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: '' },
    originalAnswer: { type: String, trim: true, default: '' },
    improvedAnswer: { type: String, trim: true, default: '' },
    difficulty: { type: String, enum: QUESTION_DIFFICULTY, default: 'medium' },
    evaluation: { type: String, trim: true, default: '' },
    interviewerFeedback: { type: String, trim: true, default: '' },
    learningNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

interviewQuestionSchema.index({ userId: 1, interviewId: 1 });
interviewQuestionSchema.index({ userId: 1, category: 1 });

module.exports = mongoose.model('InterviewQuestion', interviewQuestionSchema);
