import type { UniversityCandidate } from "@/data/mockData";
import { UiIcon } from "@/components/UiIcon";
import { programName } from "@/lib/school-links";
import type { EventFormState } from "@/lib/oc-form";
import styles from "./VisitActions.module.css";

export function fillVisitSchool(form: EventFormState, candidate: UniversityCandidate): EventFormState {
  const title = candidate.schoolKind === "high-school" ? "学校見学" : "オープンキャンパス";
  const useDefault = (value: string) => value === "オープンキャンパス" || value === "学校見学";
  return {
    ...form,
    university: candidate.university,
    facultyDepartment: programName(candidate),
    eventName: useDefault(form.eventName) ? title : form.eventName,
    eventType: useDefault(form.eventType) ? title : form.eventType,
  };
}

type Props = {
  candidates: UniversityCandidate[];
  form: EventFormState;
  onChange: (next: EventFormState) => void;
};

export function VisitCreateFields({ candidates, form, onChange }: Props) {
  const selected = candidates.find((school) =>
    school.university === form.university && programName(school) === form.facultyDepartment,
  );

  return (
    <>
      {candidates.length > 0 ? (
        <label className={styles.picker}>
          <span><UiIcon name="university" aria-hidden="true" />候補から選ぶ</span>
          <select
            className="text-input"
            value={selected?.id ?? ""}
            onChange={(event) => {
              const school = candidates.find((item) => item.id === event.target.value);
              if (school) onChange(fillVisitSchool(form, school));
            }}
          >
            <option value="" disabled>選択するか、下に直接入力</option>
            {candidates.map((school) => (
              <option key={school.id} value={school.id}>
                {[school.university, programName(school)].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="field-block">
        <span className="field-label">参加状況</span>
        <div className={styles.statuses} role="group" aria-label="参加状況">
          {(["検討中", "予約済み", "参加済み"] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={form.status === status}
              onClick={() => onChange({ ...form, status })}
            >
              {status}
            </button>
          ))}
        </div>
        <p className="muted-text">この端末に保存します。学校への予約は別途必要です。</p>
      </div>
    </>
  );
}
