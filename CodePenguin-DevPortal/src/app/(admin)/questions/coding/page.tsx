"use client"
import { useEffect } from "react"
import { useRouter } from "next/navigation"

/** Redirect old /questions/coding route to the new Question Builder */
export default function RedirectPage() {
    const router = useRouter()
    useEffect(() => {
        sessionStorage.removeItem("qb_question")
        router.replace("/question-builder/new")
    }, [router])
    return null
}
