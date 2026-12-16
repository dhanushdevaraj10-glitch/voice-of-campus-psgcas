const COMPLAINT_STATUSES = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Reopened',
  'Closed',
  'Rejected',
];

const COMPLAINT_CATEGORIES = [
  'Academic',
  'Infrastructure & Facilities',
  'Hostel & Mess',
  'IT & Network',
  'Library',
  'Laboratory',
  'Transport',
  'Examination & Results',
  'Safety & Discipline',
  'Financial / Scholarship',
  'Other',
];

const FEEDBACK_CATEGORIES = [
  'Teaching & Curriculum',
  'Campus Facilities',
  'Student Services',
  'Events & Clubs',
  'Canteen & Dining',
  'Digital & LMS',
  'General Suggestion',
];

const FEEDBACK_STATUSES = ['Submitted', 'Reviewed', 'Acknowledged'];

module.exports = {
  COMPLAINT_STATUSES,
  COMPLAINT_CATEGORIES,
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
};
