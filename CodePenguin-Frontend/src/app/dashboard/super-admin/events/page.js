"use client";
import { useState } from "react";
import { CalendarDays, Plus, X, Clock, MapPin } from "lucide-react";
import { useTheme } from "@/context/ThemeProvider";
import styles from "../superAdmin.module.css";

const MOCK_EVENTS = [
  { id: 1, title: "DSA Sprint Challenge", date: "2026-03-01", time: "10:00 AM", status: "Upcoming", participants: 45 },
  { id: 2, title: "Web Dev Assessment", date: "2026-02-28", time: "2:00 PM", status: "Upcoming", participants: 62 },
  { id: 3, title: "Python Basics Quiz", date: "2026-02-20", time: "11:00 AM", status: "Completed", participants: 78 },
  { id: 4, title: "SQL Mastery Test", date: "2026-02-15", time: "9:00 AM", status: "Completed", participants: 55 },
];

export default function EventsPage() {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [events, setEvents] = useState(MOCK_EVENTS);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ title: "", date: "", time: "", description: "" });

  function handleCreate(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.date) return;

    const newEvent = {
      id: Date.now(),
      title: form.title.trim(),
      date: form.date,
      time: form.time || "TBD",
      status: "Upcoming",
      participants: 0,
    };
    setEvents([newEvent, ...events]);
    setForm({ title: "", date: "", time: "", description: "" });
    setShowModal(false);
  }

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Events</h1>
        <p className={styles.pageSubtitle}>Manage assessments, contests, and events for your organization.</p>
      </div>

      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>All Events ({events.length})</h2>
          <button className={styles.primaryBtn} onClick={() => setShowModal(true)}>
            <Plus size={16} />
            Create Event
          </button>
        </div>

        <table className={styles.table}>
          <thead>
            <tr>
              <th>Event</th>
              <th>Date</th>
              <th>Time</th>
              <th>Participants</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>{event.title}</td>
                <td>{event.date}</td>
                <td>{event.time}</td>
                <td>{event.participants}</td>
                <td>
                  <span className={event.status === "Upcoming" ? styles.badgeBlue : styles.badgeGreen}>
                    {event.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Event Modal */}
      {showModal && (
        <div className={styles.modalOverlay} onClick={() => setShowModal(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>Create New Event</h3>
            <form onSubmit={handleCreate}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Event Title</label>
                <input
                  type="text"
                  className={styles.formInput}
                  placeholder="e.g. DSA Sprint Challenge"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  autoFocus
                  required
                />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Date</label>
                <input
                  type="date"
                  className={styles.formInput}
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Time</label>
                <input
                  type="time"
                  className={styles.formInput}
                  value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Description (Optional)</label>
                <textarea
                  className={styles.formTextarea}
                  placeholder="Brief description of the event..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className={styles.modalActions}>
                <button type="button" className={styles.secondaryBtn} onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className={styles.primaryBtn}>
                  <CalendarDays size={16} />
                  Create Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
