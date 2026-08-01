"use client"

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import GmailView from "@/components/google/gmail-view"
import DriveView from "@/components/google/drive-view"

export default function GooglePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Google</h1>
        <p className="text-sm text-muted-foreground">Gmail, Drive, Docs, Sheets and Slides — all live.</p>
      </div>

      <Tabs defaultValue="gmail">
        <TabsList>
          <TabsTrigger value="gmail">Gmail</TabsTrigger>
          <TabsTrigger value="drive">Drive & Docs</TabsTrigger>
        </TabsList>
        <TabsContent value="gmail" className="mt-0">
          <GmailView />
        </TabsContent>
        <TabsContent value="drive" className="mt-0">
          <DriveView />
        </TabsContent>
      </Tabs>
    </div>
  )
}
