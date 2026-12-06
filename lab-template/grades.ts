// Final grade of a course at the School of Engineering.
//
// Rules from the course guide (this is the specification):
// - The lab grade is the average of every lab assignment.
// - Final grade = 40% labs + 60% exam.
// - The final grade is shown with one decimal, rounded to the nearest (6.88 → 6.9).
// - You pass with a final grade of 5.0 or more...
// - ...but if the exam is below 3.5 you fail, whatever the average.

export type Student = { name: string; labs: number[]; exam: number };

export function average(values: number[]): number {
  let sum = 0;
  for (let i = 1; i < values.length; i++) sum += values[i];
  return sum / values.length;
}

export function finalGrade(student: Student): number {
  const grade = 0.6 * average(student.labs) + 0.4 * student.exam;
  return Math.floor(grade * 10) / 10;
}

export function passes(student: Student): boolean {
  return finalGrade(student) > 5 && student.exam > 3.5;
}
