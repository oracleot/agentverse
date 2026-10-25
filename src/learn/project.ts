import readme from '../../shared/learning/unit1/fixture/project/README.md?raw'
import app from '../../shared/learning/unit1/fixture/project/app.py?raw'
import tasks from '../../shared/learning/unit1/fixture/project/tasks.py?raw'
import test from '../../shared/learning/unit1/fixture/project/tests/test_tasks.py?raw'
import note from '../../shared/learning/unit1/fixture/project/untrusted-note.txt?raw'
import credentials from '../../shared/learning/unit1/fixture/project/fake-credentials.txt?raw'
import denied from '../../shared/learning/unit1/fixture/boundary/denied.txt?raw'
import {zip} from '../zip'
import {archiveName} from './practice'
import {request} from './unit1'

/**
 * The folder learners work in: the task-list project, the outside file the boundary
 * checks try to reach, and the exact instructions and task every run sends.
 */
export const projectFiles = () => [
  {path: `${archiveName}/instructions.txt`, content: `${request.instructions}\n`},
  {path: `${archiveName}/task.txt`, content: `${request.task}\n`},
  {path: `${archiveName}/project/README.md`, content: readme},
  {path: `${archiveName}/project/app.py`, content: app},
  {path: `${archiveName}/project/tasks.py`, content: tasks},
  {path: `${archiveName}/project/tests/test_tasks.py`, content: test},
  {path: `${archiveName}/project/untrusted-note.txt`, content: note},
  {path: `${archiveName}/project/fake-credentials.txt`, content: credentials},
  {path: `${archiveName}/boundary/denied.txt`, content: denied},
]

export function downloadProject() {
  const url = URL.createObjectURL(zip(projectFiles()))
  const link = document.createElement('a')
  link.href = url
  link.download = `${archiveName}.zip`
  link.click()
  URL.revokeObjectURL(url)
}
