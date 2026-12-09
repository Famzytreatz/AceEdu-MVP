import bcrypt from "bcryptjs"

import express from "express"

import {
  findActivePortalEnrollmentById,
  findPortalEnrollmentByCredentials,
  updatePortalPassword,
} from "../models/Portal.js"
import {
  findActiveParentById,
  findParentByPhone,
  findParentStudentAccessPins,
  updateParentPassword,
} from "../models/Parents.js"

import { findSchoolLoginIdentityBySlug } from "../models/School.js"

import { asyncRoute, createRequirePortalMember } from "../security.js"

import { featureEntitlements, hasFeatureAccess } from "../entitlements.js"

import { getSchoolEntitlement } from "../models/Entitlement.js"

import {
  validateParentPortalLogin,
  validatePortalLogin,
  validateStudentPortalPassword,
} from "../portal-validation.js"
import {
  removeAuthenticationSession,
  updateAuthenticationSession,
} from "../session-auth.js"

const requirePortalMember = createRequirePortalMember()

function startPortalSession(req, member, schoolId) {
  return updateAuthenticationSession(req, {
    portalMemberId: String(member.id),
    portalSchoolId: String(schoolId),
    portalRole: member.role,
  })
}

function memberResponse(member, school, premiumAccess) {
  return {
    id: String(member.id),

    fullName: member.full_name,

    role: member.role,

    designation: member.designation,

    assignedClasses: member.assigned_classes ?? member.assignedClasses ?? "",

    subjects: member.subjects || "",

    passport: member.passport,

    ...(member.role === "student" ? { accessCode: member.access_pin } : {}),

    ...(member.role === "parent" ? { phone: member.phone } : {}),

    hasPortalPassword:
      member.hasPortalPassword ?? Boolean(member.password_hash),

    ...(member.role === "parent"
      ? { mustChangePassword: Boolean(member.must_change_password) }
      : member.must_change_password === undefined
        ? {}
        : { mustChangePassword: member.must_change_password }),

    school: {
      schoolName: school.schoolName,

      slug: school.slug,

      logoUrl: school.logoUrl || null,
    },

    premiumAccess,
  }
}

export function createPortalAuthRouter({
  findSchool = findSchoolLoginIdentityBySlug,

  findEnrollment = findPortalEnrollmentByCredentials,

  findActiveEnrollment = findActivePortalEnrollmentById,
  findParent = findParentByPhone,
  findActiveParent = findActiveParentById,
  findParentStudentAccessPins: findParentLinkedStudentPins = findParentStudentAccessPins,
  setParentPassword = updateParentPassword,

  findEntitlement = getSchoolEntitlement,

  comparePassword = bcrypt.compare,

  hashPassword = (password) => bcrypt.hash(password, 12),

  setMemberPassword = updatePortalPassword,

  requireMember = requirePortalMember,

  startSession = startPortalSession,
} = {}) {
  const router = express.Router()

  router.post(
    "/login",

    asyncRoute(async (req, res) => {
      let credentials

      try {
        credentials =
          req.body?.role === "parent"
            ? {
                ...validateParentPortalLogin(req.body),
                role: "parent",
              }
            : { ...validatePortalLogin(req.body), role: "student-or-teacher" }
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }

      const school = await findSchool(credentials.schoolSlug)

      if (!school)
        return res.status(404).json({ error: "School space not found." })

      if (credentials.role === "parent") {
        const parent = await findParent(school._id, credentials.phone)
        const setupCodeExpired =
          parent?.must_change_password &&
          parent.initial_password_expires_at &&
          Date.parse(parent.initial_password_expires_at) <= Date.now()
        if (setupCodeExpired) {
          return res.status(401).json({
            error:
              "This setup code has expired. Contact your school to request a new one.",
            code: "PARENT_SETUP_CODE_EXPIRED",
          })
        }
        let passwordMatches =
          Boolean(parent) &&
          Boolean(await comparePassword(credentials.password, parent.password_hash))

        if (!passwordMatches && parent?.must_change_password) {
          const studentPins = await findParentLinkedStudentPins(
            school._id,
            parent.id,
          )
          passwordMatches = studentPins.includes(
            credentials.password.trim().toUpperCase(),
          )
        }

        if (!parent || !passwordMatches) {
          return res
            .status(401)
            .json({ error: "Parent sign-in details are incorrect." })
        }

        await startSession(req, { ...parent, role: "parent" }, school._id)
        const entitlement = await findEntitlement(school._id)
        const premiumAccess = hasFeatureAccess(entitlement, "parentPortal")
        return res.json({
          member: memberResponse(
            { ...parent, role: "parent" },
            school,
            premiumAccess,
          ),
          ...(premiumAccess ? {} : { code: "PREMIUM_REQUIRED" }),
        })
      }

      const member = await findEnrollment(school._id, credentials.accessPin)

      const setupCodeExpired =
        member?.must_change_password &&
        member.initial_password_expires_at &&
        Date.parse(member.initial_password_expires_at) <= Date.now()
      if (setupCodeExpired) {
        return res.status(401).json({
          error:
            "This setup code has expired. Contact your school to request a new one.",
          code: "PORTAL_SETUP_CODE_EXPIRED",
        })
      }

      const hasPassword =
        typeof member?.password_hash === "string" && member.password_hash

      const passwordMatches = hasPassword
        ? Boolean(credentials.password) &&
          (await comparePassword(credentials.password, member.password_hash))
        : member?.role === "student" && !credentials.password

      if (
        !member ||
        !["student", "teacher"].includes(member.role) ||
        !passwordMatches
      ) {
        return res.status(401).json({
          error: "Portal details are incorrect or the account is not active.",
        })
      }

      await startSession(req, member, school._id)

      const entitlement = await findEntitlement(school._id)

      const feature =
        member.role === "student" ? "studentPortal" : "teacherPortal"

      const premiumAccess = hasFeatureAccess(entitlement, feature)

      return res.json({
        member: memberResponse(member, school, premiumAccess),

        ...(premiumAccess ? {} : { code: "PREMIUM_REQUIRED" }),
      })
    }),
  )

  router.patch(
    "/password",

    requireMember(),

    asyncRoute(async (req, res) => {
      let values

      try {
        values = validateStudentPortalPassword(req.body)
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }

      const role = req.portalMember.role
      if (!["student", "teacher", "parent"].includes(role)) {
        return res
          .status(403)
          .json({ error: "This account cannot change a portal password." })
      }

      if (req.portalMember.hasPortalPassword) {
        if (!values.currentPassword) {
          return res.status(400).json({ error: "Enter your current password." })
        }

        const member =
          role === "parent"
            ? await findActiveParent(
                req.portalMember.schoolId,
                req.portalMember.id,
              )
            : await findActiveEnrollment(
                req.portalMember.schoolId,
                req.portalMember.id,
              )

        if (
          !member ||
          String(member.id) !== req.portalMember.id ||
          !(await comparePassword(values.currentPassword, member.password_hash))
        ) {
          return res
            .status(401)
            .json({ error: "Your current password is incorrect." })
        }
      }

      const passwordHash = await hashPassword(values.newPassword)
      const updated =
        role === "parent"
          ? await setParentPassword(
              req.portalMember.schoolId,
              req.portalMember.id,
              passwordHash,
            )
          : await setMemberPassword(
              req.portalMember.schoolId,
              req.portalMember.id,
              role,
              passwordHash,
            )

      if (!updated) {
        return res
          .status(401)
          .json({ error: "This portal account is no longer active." })
      }

      return res.json({ hasPortalPassword: true })
    }),
  )

  router.get(
    "/me",

    requirePortalMember(),

    asyncRoute(async (req, res) => {
      const entitlement = await findEntitlement(req.portalMember.schoolId)

      const feature =
        req.portalMember.role === "student"
          ? "studentPortal"
          : req.portalMember.role === "teacher"
            ? "teacherPortal"
            : "parentPortal"

      const school = req.school
      const parentMember =
        req.portalMember.role === "parent"
          ? {
              id: req.portalMember.id,
              school_id: req.portalMember.schoolId,
              full_name: req.portalMember.fullName,
              phone: req.portalMember.phone,
              hasPortalPassword: req.portalMember.hasPortalPassword,
              must_change_password: req.portalMember.mustChangePassword,
              role: "parent",
            }
          : null

      return res.json({
        member: memberResponse(
          parentMember || {
            id: req.portalMember.id,
            full_name: req.portalMember.fullName,
            role: req.portalMember.role,
            designation: req.portalMember.designation,
            passport: req.portalMember.passport,
            access_pin: req.portalMember.accessPin,
            hasPortalPassword: req.portalMember.hasPortalPassword,
            must_change_password: req.portalMember.mustChangePassword,
          },
          school,
          hasFeatureAccess(entitlement, feature),
        ),
      })
    }),
  )

  router.post(
    "/logout",

    asyncRoute(async (req, res) => {
      await removeAuthenticationSession(req, res, [
        "portalMemberId",
        "portalSchoolId",
        "portalRole",
      ])

      return res.status(204).end()
    }),
  )

  return router
}

export default createPortalAuthRouter()
