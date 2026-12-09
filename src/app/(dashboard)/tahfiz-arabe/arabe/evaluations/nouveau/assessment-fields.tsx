'use client'

import { useMemo, useState } from 'react'

type SchoolYear = { id: string; name: string; is_current: boolean }
type AcademicPeriod = { id: string; name: string; school_year_id: string; is_closed: boolean }
type ArabicLevel = {
  id: string
  name: string
  name_fr: string | null
  code: string
  education_stage: string | null
}
type ArabicSubject = { id: string; name: string; code: string; education_stage: string | null; is_active: boolean }
type Teacher = { id: string; first_name: string; last_name: string; employee_number: string }
type Responsibility = { level_id: string; subject_id: string; teacher_id: string }

export function ArabicAssessmentFields({
  years,
  periods,
  levels,
  subjects,
  teachers,
  responsibilities,
  initialYearId,
}: {
  years: SchoolYear[]
  periods: AcademicPeriod[]
  levels: ArabicLevel[]
  subjects: ArabicSubject[]
  teachers: Teacher[]
  responsibilities: Responsibility[]
  initialYearId: string
}) {
  const [schoolYearId, setSchoolYearId] = useState(initialYearId)
  const [periodId, setPeriodId] = useState('')
  const [levelId, setLevelId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [teacherId, setTeacherId] = useState('')

  const availablePeriods = useMemo(
    () => periods.filter(period => period.school_year_id === schoolYearId && !period.is_closed),
    [periods, schoolYearId],
  )
  const selectedLevel = levels.find(level => level.id === levelId)
  const availableSubjects = subjects.filter(subject =>
    subject.is_active
    && (!selectedLevel?.education_stage
      || !subject.education_stage
      || subject.education_stage === selectedLevel.education_stage),
  )
  const responsibleTeacherIds = new Set(
    responsibilities
      .filter(item => item.level_id === levelId && item.subject_id === subjectId)
      .map(item => item.teacher_id),
  )
  const availableTeachers = teachers.filter(teacher => responsibleTeacherIds.has(teacher.id))

  return <>
    <label className="field">
      <span className="label">Année scolaire</span>
      <select
        className="select"
        name="schoolYearId"
        value={schoolYearId}
        onChange={event => {
          setSchoolYearId(event.target.value)
          setPeriodId('')
          setLevelId('')
          setSubjectId('')
          setTeacherId('')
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
        onChange={event => setPeriodId(event.target.value)}
        required
        disabled={!schoolYearId || !availablePeriods.length}
      >
        <option value="">{availablePeriods.length ? 'Choisir une période' : 'Aucune période ouverte pour cette année'}</option>
        {availablePeriods.map(period => <option key={period.id} value={period.id}>{period.name}</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Classe / Niveau Arabe</span>
      <select
        className="select"
        name="levelId"
        value={levelId}
        onChange={event => {
          setLevelId(event.target.value)
          setSubjectId('')
          setTeacherId('')
        }}
        required
      >
        <option value="">{levels.length ? 'Choisir un niveau Arabe' : 'Aucun niveau Arabe actif disponible'}</option>
        {levels.map(level => (
          <option key={level.id} value={level.id}>
            {level.name_fr ? `${level.name_fr} / ` : ''}{level.name} ({level.code})
          </option>
        ))}
      </select>
    </label>
    <label className="field">
      <span className="label">Matière Arabe</span>
      <select
        className="select"
        name="subjectId"
        value={subjectId}
        onChange={event => {
          setSubjectId(event.target.value)
          setTeacherId('')
        }}
        required
        disabled={!levelId}
      >
        <option value="">
          {availableSubjects.length ? 'Choisir une matière Arabe' : 'Aucune matière Arabe configurée pour ce niveau'}
        </option>
        {availableSubjects.map(subject => (
          <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>
        ))}
      </select>
    </label>
    <label className="field">
      <span className="label">Enseignant responsable Arabe</span>
      <select
        className="select"
        name="teacherId"
        value={teacherId}
        onChange={event => setTeacherId(event.target.value)}
        required
        disabled={!levelId || !subjectId}
      >
        <option value="">{availableTeachers.length ? 'Choisir l’enseignant responsable' : 'Aucun enseignant affecté à cette matière et ce niveau'}</option>
        {availableTeachers.map(teacher => (
          <option key={teacher.id} value={teacher.id}>
            {teacher.last_name} {teacher.first_name} ({teacher.employee_number})
          </option>
        ))}
      </select>
    </label>
  </>
}
