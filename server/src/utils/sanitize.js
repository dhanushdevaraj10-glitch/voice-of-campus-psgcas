function publicStudent(student, deptMap = new Map()) {
  if (!student) return null;
  const dept = deptMap.get(student.departmentId);
  return {
    id: student.id,
    rollNumber: student.rollNumber,
    fullName: student.fullName,
    email: student.email,
    phone: student.phone,
    departmentId: student.departmentId,
    departmentName: dept ? dept.name : '',
    departmentCode: dept ? dept.code : '',
    batchYear: student.batchYear,
    isActive: student.isActive,
    lastLoginAt: student.lastLoginAt,
    createdAt: student.createdAt,
  };
}

function publicAdmin(admin, deptMap = new Map()) {
  if (!admin) return null;
  const dept = admin.departmentId ? deptMap.get(admin.departmentId) : null;
  return {
    id: admin.id,
    username: admin.username,
    fullName: admin.fullName,
    email: admin.email,
    designation: admin.designation,
    departmentId: admin.departmentId,
    departmentName: dept ? dept.name : null,
    role: admin.role,
    isActive: admin.isActive,
    lastLoginAt: admin.lastLoginAt,
    createdAt: admin.createdAt,
  };
}

function formatComplaint(complaint, { viewerRole, deptMap = new Map(), studentMap = new Map(), history = null, responses = null }) {
  const dept = deptMap.get(complaint.departmentId);
  const assignedDept = complaint.assignedDepartmentId ? deptMap.get(complaint.assignedDepartmentId) : null;

  let submittedBy = null;
  if (viewerRole === 'admin') {
    submittedBy = {
      isAnonymous: true,
      rollNumber: 'Anonymous',
      fullName: 'Anonymous Student',
      departmentName: null,
    };
  } else {
    const stu = studentMap.get(complaint.studentId);
    submittedBy = {
      isAnonymous: complaint.isAnonymous,
      rollNumber: stu ? stu.rollNumber : '',
      fullName: stu ? stu.fullName : '',
    };
  }

  const out = {
    id: complaint.id,
    complaintCode: complaint.complaintCode,
    isAnonymous: viewerRole === 'admin' ? true : complaint.isAnonymous,
    title: complaint.title,
    description: complaint.description,
    category: complaint.category,
    departmentId: complaint.departmentId,
    departmentName: dept ? dept.name : '',
    departmentCode: dept ? dept.code : '',
    assignedDepartmentId: complaint.assignedDepartmentId,
    assignedDepartmentName: assignedDept ? assignedDept.name : null,
    assignedDepartmentCode: assignedDept ? assignedDept.code : null,
    location: complaint.location,
    status: complaint.status,
    resolutionDetails: complaint.resolutionDetails,
    rejectionReason: complaint.rejectionReason,
    attachment: complaint.attachmentId
      ? {
          id: complaint.attachmentId,
          originalName: complaint.attachmentOriginalName,
          mimeType: complaint.attachmentMimeType,
          size: complaint.attachmentSize,
          url: `/api/complaints/${complaint.id}/attachment`,
        }
      : null,
    submittedBy,
    createdAt: complaint.createdAt,
    updatedAt: complaint.updatedAt,
  };

  if (history !== null) {
    out.history =
      viewerRole === 'admin'
        ? history.map((h) =>
            h.changedByRole === 'student'
              ? { ...h, changedById: null, changedByName: 'Anonymous Student' }
              : h
          )
        : history;
  }
  if (responses !== null) {
    out.responses =
      viewerRole === 'admin'
        ? responses.map((r) =>
            r.authorRole === 'student'
              ? { ...r, authorId: null, authorName: 'Anonymous Student' }
              : r
          )
        : responses;
  }
  return out;
}

function formatFeedback(item, { viewerRole }) {
  const submittedBy =
    viewerRole === 'admin'
      ? {
          isAnonymous: true,
          rollNumber: 'Anonymous',
          fullName: 'Anonymous Student',
        }
      : {
          isAnonymous: item.isAnonymous,
        };

  return {
    id: item.id,
    feedbackCode: item.feedbackCode,
    isAnonymous: viewerRole === 'admin' ? true : item.isAnonymous,
    title: item.title,
    message: item.message,
    category: item.category,
    status: item.status,
    adminReply: item.adminReply,
    repliedByAdminName: item.repliedByAdminName,
    repliedAt: item.repliedAt,
    submittedBy,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

module.exports = {
  publicStudent,
  publicAdmin,
  formatComplaint,
  formatFeedback,
};
