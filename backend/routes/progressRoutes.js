const express = require("express");
const Assignment = require("../models/Assignment");
const Attendance = require("../models/Attendance");
const Goal = require("../models/Goal");
const StudySession = require("../models/StudySession");
const { getCached, setCached } = require("../services/redisService");

const router = express.Router();

async function requestServiceRecords(baseUrl, path, authorization) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { Authorization: authorization } });
  if (!response.ok) throw new Error(`The ${path.split("/").filter(Boolean)[1]} service returned ${response.status}.`);
  return response.json();
}

router.get("/summary", async (req, res, next) => {
  try {
    const userId = req.user.id;
    const cacheKey = `planner:${userId}:progress`;
    const cached = await getCached(cacheKey);
    if (cached !== null) return res.json(cached);
    let assignments;
    let sessions;
    let attendance;
    let goals;
    if (process.env.SERVICE_NAME === "progress") {
      const authorization = req.headers.authorization;
      [assignments, sessions, attendance, goals] = await Promise.all([
        requestServiceRecords(process.env.ASSIGNMENTS_URL, "/api/assignments", authorization),
        requestServiceRecords(process.env.STUDY_SESSIONS_URL, "/api/study-sessions", authorization),
        requestServiceRecords(process.env.ATTENDANCE_URL, "/api/attendance", authorization),
        requestServiceRecords(process.env.GOALS_URL, "/api/goals", authorization),
      ]);
    } else {
      [assignments, sessions, attendance, goals] = await Promise.all([
        Assignment.find({ userId }).select("status"),
        StudySession.find({ userId }).select("durationMinutes completed"),
        Attendance.find({ userId }).select("present"),
        Goal.find({ userId }).select("progress completed"),
      ]);
    }
    const markedAttendance = attendance.length;
    const summary = {
      assignments: { total: assignments.length, completed: assignments.filter((item) => item.status === "Completed").length },
      study: { totalMinutes: sessions.reduce((sum, item) => sum + item.durationMinutes, 0), completedSessions: sessions.filter((item) => item.completed).length },
      attendance: { total: markedAttendance, present: attendance.filter((item) => item.present).length, percentage: markedAttendance ? Math.round(attendance.filter((item) => item.present).length / markedAttendance * 100) : 0 },
      goals: { total: goals.length, averageProgress: goals.length ? Math.round(goals.reduce((sum, item) => sum + item.progress, 0) / goals.length) : 0 },
    };
    await setCached(cacheKey, summary);
    res.json(summary);
  } catch (error) { next(error); }
});

module.exports = router;
