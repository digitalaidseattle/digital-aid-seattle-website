/*
 * @2023 Digital Aid Seattle
 */
import { Image } from 'sanity'

type OSEvent = {
  _id: string
  _createdAt: Date
  title: string
  date: string
  start: string
  end: string
  location: string
  description: string
  image: Image
  rsvpLink: string
  active: boolean
  partner: string
  id: string
  about: string
  activity: Image
}

type TeamMember = {
  _id: string
  _createdAt: Date
  name: string
  role: string
  image: Image
  url: string
  linkedIn?: string
  showLinkedIn?: boolean
}

type Volunteer = Entity & {
  _createdAt: Date,
  name: string,
  role: string,
  status: string,
  url: string,
  cadreContributor: string[],
  linkedIn: string,
  showLinkedIn: boolean,
}

type DASPartner = Entity & {
  _createdAt: Date,
  name: string,
  role: string,
  url: string,
  foci: string[],
  description: string,
}

type DASProject = {
  _id: string
  _createdAt: Date
  orderRank: string
  id: string
  title: string
  partner: string
  painpoint: string
  programAreas: string[]
  description: string
  status: "Submitted by Partner"
  | "Ready for consideration"
  | "Active"
  | "Under Evaluation"
  | "Declined"
  | "Completed"
  projectLink: string
  duration?: { start: string; end: string }
  image: Image
  problem: string
  solution: string
  impact: string
  rolesNeeded: DASVolunteerRoleBasicInfo[]
  currentTeam: TeamMember[]
  display: boolean
  imageSrc: string
  ventureCode: string
  githubRepo?: string
  appLink?: string
  stage?: string
  stageNote?: string
}

type DASQandA = {
  _id: string
  _createdAt: Date
  question: string
  answer: string
}

type DASFaq = {
  _id: string
  _createdAt: Date
  name: string
  title: string
  description: string
  qandas: DASQandA[]
  orderRank: string
}

type DASFeature = {
  _id: string
  _createdAt: Date
  name: string
  enabled: boolean
}

type DASVolunteerRoleBasicInfo = {
  role: string
  key: string
  category: string[]
}

type DASVolunteerRole = Entity & {
  location: string
  duration: string
  headline: string
  description?: string
  whyJoin: string
  aboutUs: string
  responsibilities: string
  preferredQualifications: string
  keyAttributesToSuccess: string
  keyTechnologies?: string
  venture?: string
  applicationLink?: string
  urgency?: number
  keyTechnologiesIds?: string[]
} & DASVolunteerRoleBasicInfo

type DASTestimonial = {
  _id: string
  _createdAt: Date
  title: string
  quote: string
  name: string
  avatar: Image
  role: string
  active: boolean
  orderRank: string
}

type DASPageCopy = {
  _id: string
  _createdAt: Date
  page: string
  key: string
  copy: string
}

export interface DASNewsletter {
  _id: string
  title: string
  date: string
  description: string
  image?: Image
  fileUrl: string
  active?: boolean
}
