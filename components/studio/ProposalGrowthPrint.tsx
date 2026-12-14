"use client";

import { ArrowRight, CircleDollarSign, LockKeyhole, Server } from "lucide-react";
import { hardwareStrip, type GrowthPage } from "@/lib/proposal-growth";

/**
 * Page 3 on paper, after the owner's v20 proposal: four boxes around the
 * customer's data (the hexagon), the banner, and — for a system on the
 * customer's own server — what that hardware buys them. A page of its own.
 */
const ICONS = { server: Server, lock: LockKeyhole, coin: CircleDollarSign } as const;

export default function ProposalGrowthPrint({ growth: g, customerShort }: { growth: GrowthPage; customerShort: string }) {
  const phase = g.phase.filter((x) => x.trim());
  const ai = g.ai.filter((x) => x.text.trim());
  const adjust = g.adjust.filter((x) => x.trim());
  const next = g.next.filter((x) => x.trim());
  const hw = g.hardware ? hardwareStrip(g, customerShort) : null;

  return (
    <section className="p-grow">
      <h2 className="p-grow-title">{g.title}</h2>
      {g.subtitle.trim() && <p className="p-grow-sub">{g.subtitle}</p>}

      <div className="p-grow-grid">
        <div className="p-grow-box is-left">
          <p className="p-grow-head">
            <span className="p-grow-n">1</span> เปิดใช้ {phase.length} โมดูล
            <span className="p-grow-tag">เฟสแรก</span>
          </p>
          <table className="p-grow-rows">
            <tbody>
              {g.start.trim() && (
                <tr>
                  <th className="p-grow-start">เริ่มต้น</th>
                  <td>{g.start}</td>
                </tr>
              )}
              {phase.map((m, i) => (
                <tr key={i}>
                  <th>{i + 1}</th>
                  <td>{m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-grow-box">
          <p className="p-grow-head">
            <span className="p-grow-n">2</span> ต่อยอดด้วย AI
            <span className="p-grow-tag is-in">รวมในค่ารายเดือนแล้ว</span>
          </p>
          <table className="p-grow-rows">
            <tbody>
              {ai.map((x, i) => (
                <tr key={i}>
                  <td>{x.text}</td>
                  <td className="p-grow-ai-tag">{x.tag}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-grow-box is-left">
          <p className="p-grow-head">
            <span className="p-grow-n">3</span> ปรับให้ตรงหน้างาน
            <span className="p-grow-tag is-in">รวมในค่ารายเดือนแล้ว</span>
          </p>
          <ul className="p-grow-list">
            {adjust.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>

        <div className="p-grow-box is-later">
          <p className="p-grow-head">
            <span className="p-grow-n">4</span> เพิ่มโมดูลใหม่
            <span className="p-grow-tag is-later">เมื่อพร้อม</span>
          </p>
          <ul className="p-grow-list">
            {next.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>

        <div className="p-grow-hex" aria-hidden>
          <div>
            <strong>
              คลังข้อมูล
              <br />
              ความรู้ธุรกิจ
            </strong>
            <span>Business Data Platform</span>
          </div>
        </div>
      </div>

      {g.banner.trim() && <p className="p-grow-banner">{g.banner}</p>}

      {hw && (
        <div className="p-grow-hw">
          <p className="p-grow-hw-title">
            {hw.title} <span>{hw.tag}</span>
          </p>
          <div className="p-grow-hw-steps">
            {hw.steps.map((s, i) => {
              const Icon = ICONS[s.icon];
              return (
                <div key={i} className="p-grow-hw-step">
                  {i > 0 && <ArrowRight className="p-grow-hw-arrow" size={16} aria-hidden />}
                  <span className="p-grow-hw-icon">
                    <Icon size={18} aria-hidden />
                  </span>
                  <p className="p-grow-hw-head">{s.title}</p>
                  <p className="p-grow-hw-text">
                    {s.text} <strong>{s.strong}</strong>
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
