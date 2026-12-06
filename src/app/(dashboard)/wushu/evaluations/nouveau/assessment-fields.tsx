'use client'

import { useMemo, useState } from 'react'

type SchoolYear = { id: string; name: string; is_current: boolean }
type AcademicPeriod = {
  id: string
  name: string
  school_year_id: string
  start_date: string
  end_date: string
  is_closed: boolean
}
type WushuGroup = {
  id: string
  name: string
  level: string | null
  teacher_id: string | null
  teacher_first_name: string | null
  teacher_last_name: string | null
}

export function WushuAssessmentFields({
  years,
  periods,
  groups,
  initialYearId,
}: {
  years: SchoolYear[]
  periods: AcademicPeriod[]
  groups: WushuGroup[]
  initialYearId: string
}) {
  const [schoolYearId, setSchoolYearId] = useState(initialYearId)
  const [periodId, setPeriodId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [evaluationDate, setEvaluationDate] = useState('')

  const availablePeriods = useMemo(
    () => periods.filter(period => period.school_year_id === schoolYearId && !period.is_closed),
    [periods, schoolYearId],
  )
  const selectedGroup = groups.find(group => group.id === groupId)
  const selectedPeriod = availablePeriods.find(period => period.id === periodId)

  return (
    <>
      <label className="field">
        <span className="label">Année scolaire</span>
        <select
          className="select"
          name="schoolYearId"
          value={schoolYearId}
          onChange={event => {
            setSchoolYearId(event.target.value)
            setPeriodId('')
            setEvaluationDate('')
          }}
          required
        >
          <option value="">Choisir une année</option>
          {years.map(year => <option key={year.id} value={year.id}>{year.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="label">Période</span>
        <select
          className="select"
          name="periodId"
          value={periodId}
          onChange={event => {
            setPeriodId(event.target.value)
            setEvaluationDate('')
          }}
          required
          disabled={!schoolYearId || !availablePeriods.length}
        >
          <option value="">
            {availablePeriods.length ? 'Choisir une période' : 'Aucune période ouverte pour cette année'}
          </option>
          {availablePeriods.map(period => <option key={period.id} value={period.id}>{period.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="label">Classe / Groupe Wushu</span>
        <select
          className="select"
          name="groupId"
          value={groupId}
          onChange={event => setGroupId(event.target.value)}
          required
        >
          <option value="">Choisir un groupe</option>
          {groups.map(group => (
            <option key={group.id} value={group.id} disabled={!group.teacher_id}>
              {group.name}{group.level ? ` · ${group.level}` : ''}
              {!group.teacher_id ? ' · aucun coach affecté' : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="label">Matière / Domaine technique</span>
        <input
          className="input"
          name="skillArea"
          placeholder="Ex. Tao imposé, combat, technique"
          maxLength={160}
          required
        />
      </label>
      <label className="field">
        <span className="label">Enseignant / Coach</span>
        <input
          className="input"
          value={selectedGroup?.teacher_id
            ? `${selectedGroup.teacher_last_name} ${selectedGroup.teacher_first_name}`
            : groupId ? 'Aucun coach affecté à ce groupe' : 'Choisissez d’abord un groupe'}
          readOnly
        />
        <input type="hidden" name="teacherId" value={selectedGroup?.teacher_id ?? ''} />
      </label>
      <input type="hidden" name="evaluationDate" value={evaluationDate} />
      <label className="field">
        <span className="label">Date</span>
        <input
          className="input"
          type="date"
          value={evaluationDate}
          onChange={event => setEvaluationDate(event.target.value)}
          min={selectedPeriod?.start_date}
          max={selectedPeriod?.end_date}
          required
        />
      </label>
    </>
  )
}
