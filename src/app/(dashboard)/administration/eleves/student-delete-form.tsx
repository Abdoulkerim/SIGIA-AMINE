'use client'

import type { FormEvent } from 'react'
import { deleteStudent } from './actions'

type StudentDeleteFormProps = {
  studentId: string
  studentName: string
  studentNumber: string
}

export function StudentDeleteForm({ studentId, studentName, studentNumber }: StudentDeleteFormProps) {
  function confirmDeletion(event: FormEvent<HTMLFormElement>) {
    if (!window.confirm(`Voulez-vous vraiment supprimer définitivement ${studentName} (matricule ${studentNumber}) ? Cette action est irréversible.`)) {
      event.preventDefault()
    }
  }

  return (
    <form action={deleteStudent} className="delete-action" onSubmit={confirmDeletion}>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="confirmation" value="SUPPRIMER" />
      <button className="button button-danger" type="submit">Supprimer définitivement</button>
    </form>
  )
}
