import express from "express"
import {
  findSchoolByShortName as findSchoolByShortNameModel,
  findSchoolBySlug,
} from "../models/School.js"
import { asyncRoute } from "../security.js"
import { publicSchoolBranding, validateSchoolSlug } from "../school-slugs.js"
import { validateSchoolShortName } from "../validation.js"

export function createSchoolsRouter(
  findSchool = findSchoolBySlug,
  findSchoolByShortName = findSchoolByShortNameModel,
) {
  const router = express.Router()

  router.get(
    "/short-name/:shortName",
    asyncRoute(async (req, res) => {
      let shortName
      try {
        shortName = validateSchoolShortName({
          shortName: req.params.shortName,
        })
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }

      const school = await findSchoolByShortName(shortName)
      if (!school) return res.status(404).json({ error: "School space not found." })

      return res.json({ school: publicSchoolBranding(school) })
    }),
  )

  router.get(
    "/:slug",
    asyncRoute(async (req, res) => {
      let slug
      try {
        slug = validateSchoolSlug(req.params.slug)
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }

      const school = await findSchool(slug)
      if (!school) return res.status(404).json({ error: "School space not found." })

      return res.json({ school: publicSchoolBranding(school) })
    }),
  )

  return router
}

export default createSchoolsRouter()
