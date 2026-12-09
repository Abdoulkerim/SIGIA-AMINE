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
type WushuSubject = { id: string; name: string }
type WushuAssignment = {
  group_id: string
  subject_id: string
  teacher_id: string
  first_name: string
  last_name: string
}

export function WushuAssessmentFields({
  years,
  periods,
  groups,
  subjects,
  assignments,
  initialYearId,
}: {
  years: SchoolYear[]
  periods: AcademicPeriod[]
  groups: WushuGroup[]
  subjects: WushuSubject[]
  assignments: WushuAssignment[]
  initialYearId: string
}) {
  const [schoolYearId, setSchoolYearId] = useState(initialYearId)
  const [periodId, setPeriodId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [evaluationDate, setEvaluationDate] = useState('')

  const availablePeriods = useMemo(
    () => periods.filter(period => period.school_year_id === schoolYearId && !period.is_closed),
    [periods, schoolYearId],
  )
  const selectedPeriod = availablePeriods.find(period => period.id === periodId)
  const selectedSubject = subjects.find(subject => subject.id === subjectId)
  const availableSubjects = subjects.filter(subject =>
    assignments.some(assignment => assignment.group_id === groupId && assignment.subject_id === subject.id),
  )
  const availableTeachers = assignments.filter(assignment =>
    assignment.group_id === groupId && assignment.subject_id === subjectId,
  )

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
          onChange={event => {
            setGroupId(event.target.value)
            setSubjectId('')
            setTeacherId('')
          }}
          required
        >
          <option value="">Choisir un groupe</option>
          {groups.map(group => (
            <option key={group.id} value={group.id}>
              {group.name}{group.level ? ` · ${group.level}` : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="label">Matière / Domaine technique</span>
        <select
          className="select"
          name="subjectId"
          value={subjectId}
          onChange={event => {
            setSubjectId(event.target.value)
            setTeacherId('')
          }}
          required
          disabled={!groupId}
        >
          <option value="">
            {availableSubjects.length ? 'Choisir une matière Wushu' : 'Aucune matière affectée à ce groupe'}
          </option>
          {availableSubjects.map(subject => (
            <option key={subject.id} value={subject.id}>{subject.name}</option>
          ))}
        </select>
        <input type="hidden" name="skillArea" value={selectedSubject?.name ?? ''} />
      </label>
      <label className="field">
        <span className="label">Enseignant responsable / Coach</span>
        <select
          className="select"
          name="teacherId"
          value={teacherId}
          onChange={event => setTeacherId(event.target.value)}
          disabled={!groupId || !subjectId}
          required
        >
          <option value="">
            {availableTeachers.length ? 'Choisir le coach affecté' : 'Aucun coach affecté à cette matière et ce groupe'}
          </option>
          {availableTeachers.map(assignment => (
            <option key={assignment.teacher_id} value={assignment.teacher_id}>
              {assignment.last_name} {assignment.first_name}
            </option>
          ))}
        </select>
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
