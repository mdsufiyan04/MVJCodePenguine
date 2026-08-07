"use client";
import { Quote } from "lucide-react";
import styles from "./Testimonials.module.css";

const testimonials = [
  {
    name: "Rahul Sharma",
    role: "3rd Year, CSE",
    quote: "CodePenguin made our lab assessments so much smoother. The real-time code editor is amazing!",
  },
  {
    name: "Priya Reddy",
    role: "2nd Year, ISE",
    quote: "I love how I can practice in multiple languages. The instant feedback helps me learn faster.",
  },
  {
    name: "Dr. Anand Kumar",
    role: "HOD, Computer Science",
    quote: "A game-changer for conducting coding exams. Fair, fast, and easy to manage for our faculty.",
  },
];

export default function Testimonials() {
  return (
    <section id="testimonials" className="section">
      <div className="container">
        <h2 className="section-title">
          Loved by Students and Faculty
        </h2>
        <p className="section-subtitle">
          Hear from the community that uses CodePenguin every day.
        </p>

        <div className={styles.grid}>
          {testimonials.map((t, i) => (
            <div key={i} className={`glass-card ${styles.card}`}>
              <Quote size={28} className={styles.quoteIcon} />
              <p className={styles.quote}>{t.quote}</p>
              <div className={styles.author}>
                <div className={styles.avatar}>
                  {t.name.split(" ").map(w => w[0]).join("")}
                </div>
                <div>
                  <div className={styles.name}>{t.name}</div>
                  <div className={styles.role}>{t.role}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
