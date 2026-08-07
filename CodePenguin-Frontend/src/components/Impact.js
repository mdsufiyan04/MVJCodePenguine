"use client";
import { TrendingUp, BarChart3, Globe, Layers, CheckCircle } from "lucide-react";
import styles from "./Impact.module.css";

const impacts = [
  { icon: <TrendingUp size={22} />, text: "Increased placement success rates" },
  { icon: <BarChart3 size={22} />, text: "Data-driven training interventions" },
  { icon: <Globe size={22} />, text: "Reduced dependency on external platforms" },
  { icon: <Layers size={22} />, text: "Standardized preparation ecosystem" },
];

export default function Impact() {
  return (
    <section id="impact" className="section">
      <div className="container">
        <div className={styles.wrapper}>
          <h2 className={styles.heading}>
            Measurable Placement Improvement
          </h2>
          <p className={styles.description}>
            Institutions using this platform see tangible improvements in placement outcomes through structured, data-driven preparation.
          </p>
          <div className={styles.list}>
            {impacts.map((item, i) => (
              <div key={i} className={styles.item}>
                <div className={styles.check}>
                  <CheckCircle size={20} />
                </div>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
