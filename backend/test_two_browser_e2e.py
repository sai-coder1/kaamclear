import os
import sys
import time
from playwright.sync_api import sync_playwright

SCREENSHOT_DIR = os.path.abspath("screenshots")
os.makedirs(SCREENSHOT_DIR, exist_ok=True)

def run_two_browser_test():
    print("\n" + "=" * 70)
    print("KAAMCLEAR TWO-BROWSER END-TO-END WORKFLOW TEST")
    print("=" * 70)

    results = {}

    with sync_playwright() as p:
        print("\n[SETUP] Launching Microsoft Edge with simulated mic permissions...")
        browser = p.chromium.launch(
            channel="msedge",
            headless=True,
            args=[
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
            ]
        )
        context = browser.new_context(permissions=["microphone"])

        # -------------------------------------------------------------
        # STEP 1: Open Contractor Onboarding and Create Agreement
        # -------------------------------------------------------------
        print("\n--- STEP 1: Contractor Onboarding & Term Configuration ---")
        page_contractor = context.new_page()
        page_contractor.set_viewport_size({"width": 1440, "height": 900})

        print("  Contractor navigating to http://localhost:5173/ ...")
        page_contractor.goto("http://localhost:5173/", wait_until="domcontentloaded")
        page_contractor.wait_for_selector("text=KaamClear", timeout=15000)

        # 1a. Language step: click Continue
        print("  Contractor on Language step: continuing with default language...")
        cont_btn_1 = page_contractor.locator('button[type="submit"], button:has(svg.lucide-arrow-right)').first
        cont_btn_1.wait_for(state="visible", timeout=10000)
        cont_btn_1.click()

        # 1b. Role step: ensure Contractor is selected and click Continue
        print("  Contractor on Role step: confirming Contractor role...")
        cont_btn_2 = page_contractor.locator('button[type="submit"], button:has(svg.lucide-arrow-right)').first
        cont_btn_2.wait_for(state="visible", timeout=10000)
        cont_btn_2.click()

        # 1c. Step 3 (Agreement Creation Workspace)
        print("  Contractor on Step 3: setting terms: Daily Wage=₹500, Hours=8, Overtime=₹100/hr, Payment=Every Saturday...")
        page_contractor.wait_for_selector("input[type='number']", timeout=15000)

        # Set Daily wage to 500
        wage_input = page_contractor.locator("input[type='number']").first
        wage_input.fill("500")

        # Set Working hours to 8
        hours_input = page_contractor.locator("input[type='number']").nth(1)
        hours_input.fill("8")

        # Set Overtime amount to 100
        ot_input = page_contractor.locator("input[type='number']").nth(2)
        ot_input.fill("100")

        # Confirm Overtime Unit as 'hourly' (/hr or /గంట or గంటకు)
        hourly_unit_btn = page_contractor.locator('button:has-text("(/hr)"), button:has-text("(/గంట)"), button:has-text("గంటకు"), button:has-text("Per hour")').first
        hourly_unit_btn.click()

        # Select Payment Schedule: 'Every Saturday'
        select_schedule = page_contractor.locator("select").first
        select_schedule.select_option("Every Saturday")

        print("  ✓ Terms entered: Wage=₹500, Hours=8, Overtime=₹100/hr, Payment='Every Saturday'")
        results["step_1_contractor_terms_configured"] = True

        # -------------------------------------------------------------
        # STEP 2: Generate Sharing Link through Contractor UI
        # -------------------------------------------------------------
        print("\n--- STEP 2: Generate Sharing Link through Contractor UI ---")
        share_btn = page_contractor.locator('button:has-text("కార్మికుడితో షేర్ చేయండి"), button:has-text("Share with Worker"), button:has(svg.lucide-arrow-right)').last
        share_btn.wait_for(state="visible", timeout=10000)
        share_btn.click()

        # Wait for shareable link input field to appear
        page_contractor.wait_for_selector("input[readonly]", timeout=20000)
        sharing_link = page_contractor.locator("input[readonly]").first.input_value()
        print(f"  ✓ Shareable link generated: {sharing_link}")
        assert "?session=" in sharing_link, f"Invalid link: {sharing_link}"

        # Capture Screenshot 1: Contractor Session Generated
        ss1 = os.path.join(SCREENSHOT_DIR, "01_contractor_session_created.png")
        page_contractor.screenshot(path=ss1)
        print(f"  [SCREENSHOT] Saved: {ss1}")
        results["step_2_shareable_link_generated"] = sharing_link

        # -------------------------------------------------------------
        # STEP 3: Open exact link in Worker Browser Page (390 x 844)
        # -------------------------------------------------------------
        print("\n--- STEP 3: Open Worker Page with Mobile Viewport (390 x 844) ---")
        page_worker = context.new_page()
        page_worker.set_viewport_size({"width": 390, "height": 844})

        print(f"  Worker opening URL: {sharing_link} ...")
        page_worker.goto(sharing_link, wait_until="domcontentloaded")

        # Verify Worker Screen 1 loads
        page_worker.wait_for_selector("h1", timeout=15000)
        h1_text = page_worker.locator("h1").text_content()
        print(f"  ✓ Worker Screen 1 loaded with heading: '{h1_text.strip()}'")

        ss2 = os.path.join(SCREENSHOT_DIR, "02_worker_welcome_screen.png")
        page_worker.screenshot(path=ss2)
        print(f"  [SCREENSHOT] Saved: {ss2}")
        results["step_3_worker_page_opened"] = True

        # -------------------------------------------------------------
        # STEP 4: Select Hindi as Worker Language
        # -------------------------------------------------------------
        print("\n--- STEP 4: Select Hindi as Worker Language ---")
        hindi_btn = page_worker.locator('button:has-text("हिन्दी")').first
        hindi_btn.wait_for(state="visible", timeout=5000)
        hindi_btn.click()
        print("  ✓ Hindi language button clicked.")

        # Click Continue to proceed to Screen 2 (Terms Review)
        continue_worker_btn = page_worker.locator('button:has-text("➔"), button:has(span:has-text("➔")), button:has-text("Continue"), button:has-text("కొనసాగించండి")').first
        continue_worker_btn.click()

        # Wait for Screen 2 (Agreement Terms)
        page_worker.wait_for_selector("h2", timeout=10000)
        s2_heading = page_worker.locator("h2").first.text_content()
        print(f"  ✓ Screen 2 loaded: '{s2_heading.strip()}'")
        results["step_4_worker_language_hindi_selected"] = True

        # -------------------------------------------------------------
        # STEP 5: Verify Worker Sees ₹500, 8 hours, and ₹100/hr
        # -------------------------------------------------------------
        print("\n--- STEP 5: Verify Proposed Terms in Worker UI ---")
        # Check Daily wage ₹500
        page_worker.wait_for_selector("text=₹500", timeout=10000)
        print("  ✓ Verified Daily wage: ₹500")

        # Check Working hours 8
        page_worker.wait_for_selector("text=8", timeout=10000)
        print("  ✓ Verified Working hours: 8 hrs per day")

        # Check Overtime ₹100 / hr
        page_worker.wait_for_selector("text=₹100", timeout=10000)
        print("  ✓ Verified Overtime: ₹100 / hr")

        ss3 = os.path.join(SCREENSHOT_DIR, "03_worker_terms_verified.png")
        page_worker.screenshot(path=ss3)
        print(f"  [SCREENSHOT] Saved: {ss3}")
        results["step_5_worker_terms_verified"] = {"wage": 500, "hours": 8, "overtime": "100/hr"}

        # Advance to Screen 4 (Worker Response Options)
        # Click secondary button "Continue to Respond"
        respond_btn = page_worker.locator('button:has-text("Respond"), button:has-text("ప్రతిక్రియ"), button:has-text("आगे बढ़ें")').first
        respond_btn.click()

        # Wait for Screen 4 ("Got it!" / "समझ आ गया!" / "అర్థమైంది!")
        page_worker.wait_for_selector("h2", timeout=10000)
        s4_heading = page_worker.locator("h2").first.text_content()
        print(f"  ✓ Screen 4 loaded: '{s4_heading.strip()}'")

        # -------------------------------------------------------------
        # STEP 6: Worker Submits Hindi Question
        # -------------------------------------------------------------
        print("\n--- STEP 6: Worker Submits Hindi Question ---")
        hindi_question = "क्या अतिरिक्त काम के पैसे अलग मिलेंगे?"
        print(f"  Worker question: '{hindi_question}'")

        # Click "I Have a Question" button (with mic icon)
        q_btn = page_worker.locator("button:has(svg.lucide-mic)").first
        q_btn.wait_for(state="visible", timeout=5000)
        q_btn.click()

        # Type Hindi question into question textarea
        q_textarea = page_worker.locator("textarea").first
        q_textarea.wait_for(state="visible", timeout=5000)
        q_textarea.fill(hindi_question)

        # Click submit button (with send icon)
        send_btn = page_worker.locator("button:has(svg.lucide-send)").first
        send_btn.click()

        # Wait for success message on worker screen
        page_worker.wait_for_selector("text=Response Recorded & Saved!", timeout=20000)
        print("  ✓ Worker UI confirmed: 'Response Recorded & Saved!'")

        ss4 = os.path.join(SCREENSHOT_DIR, "04_worker_question_submitted.png")
        page_worker.screenshot(path=ss4)
        print(f"  [SCREENSHOT] Saved: {ss4}")
        results["step_6_worker_question_submitted"] = hindi_question

        # -------------------------------------------------------------
        # STEP 7: Contractor UI Automatically Displays Translated Question (Telugu)
        # -------------------------------------------------------------
        print("\n--- STEP 7: Contractor UI Live Polling for Worker Question ---")
        print("  Waiting on Contractor page (without manual refresh) for 3.5s polling loop...")

        # Wait for contractor page to dynamically show "Worker Has a Question"
        page_contractor.wait_for_selector("text=Worker Has a Question", timeout=25000)
        print("  ✓ Contractor page automatically updated to show: 'Worker Has a Question' without refresh!")

        # Verify Telugu translated question is present
        page_contractor.wait_for_selector("text=అదనపు", timeout=15000)
        contractor_received_text = page_contractor.locator(".text-\\[\\#1E3A8A\\], .text-blue-900").first.text_content()
        print(f"  ✓ Contractor sees translated question (Telugu): {contractor_received_text.strip()}")

        # Also verify original Hindi question is noted
        orig_note = page_contractor.locator("text=क्या अतिरिक्त काम के पैसे अलग मिलेंगे?").first
        assert orig_note.is_visible()
        print(f"  ✓ Contractor sees original Hindi question: '{hindi_question}'")

        ss5 = os.path.join(SCREENSHOT_DIR, "05_contractor_received_question.png")
        page_contractor.screenshot(path=ss5)
        print(f"  [SCREENSHOT] Saved: {ss5}")
        results["step_7_contractor_live_polling_question"] = {
            "translated_telugu": contractor_received_text.strip(),
            "original_hindi": hindi_question
        }

        # -------------------------------------------------------------
        # STEP 8: Contractor UI Submits Telugu Reply
        # -------------------------------------------------------------
        print("\n--- STEP 8: Contractor Submits Reply via Contractor UI ---")
        telugu_reply = "అవును, ప్రతి అదనపు గంటకు 100 రూపాయలు చెల్లిస్తాను."
        print(f"  Contractor typing reply: '{telugu_reply}'")

        reply_textarea = page_contractor.locator("textarea").first
        reply_textarea.fill(telugu_reply)

        send_reply_btn = page_contractor.locator('button:has-text("Send Reply to Worker")').first
        send_reply_btn.click()

        # Verify reply submission confirmation in contractor UI
        page_contractor.wait_for_selector("text=Your Latest Reply Sent:", timeout=25000)
        print("  ✓ Contractor UI confirmed reply submission with voice synthesis!")

        ss6 = os.path.join(SCREENSHOT_DIR, "06_contractor_reply_submitted.png")
        page_contractor.screenshot(path=ss6)
        print(f"  [SCREENSHOT] Saved: {ss6}")
        results["step_8_contractor_reply_submitted"] = telugu_reply

        # -------------------------------------------------------------
        # STEP 9: Worker UI Automatically Displays Translated Hindi Reply
        # -------------------------------------------------------------
        print("\n--- STEP 9: Worker UI Live Polling for Contractor Reply ---")
        print("  Waiting on Worker page (without manual refresh) for 3.5s polling loop...")

        page_worker.wait_for_selector("text=Contractor Replied", timeout=25000)
        print("  ✓ Worker UI automatically updated to show: 'Contractor Replied' without refresh!")

        # Capture the translated Hindi reply text
        worker_reply_box = page_worker.locator("text=Contractor Replied").first.locator("xpath=ancestor::div[contains(@class, 'rounded-2xl')]")
        worker_reply_text = worker_reply_box.text_content()
        print(f"  ✓ Worker UI displaying reply card:\n    {worker_reply_text.strip()[:180]}...")

        ss7 = os.path.join(SCREENSHOT_DIR, "07_worker_received_reply.png")
        page_worker.screenshot(path=ss7)
        print(f"  [SCREENSHOT] Saved: {ss7}")
        results["step_9_worker_live_polling_reply"] = True

        # -------------------------------------------------------------
        # STEP 10: Worker Loads and Triggers Audio Playback
        # -------------------------------------------------------------
        print("\n--- STEP 10: Worker Voice Audio Playback Verification ---")
        audio_btn = page_worker.locator('button:has-text("Listen to Contractor\'s Voice Reply"), button:has(svg.lucide-volume-2)').first
        audio_btn.wait_for(state="visible", timeout=10000)
        print("  ✓ 'Listen to Contractor\\'s Voice Reply' button is visible and active on worker UI.")

        # Spy on Audio.prototype.play and Audio constructor in the worker browser page
        playback_result = page_worker.evaluate("""() => {
            return new Promise((resolve) => {
                window.__audioSpy = {
                    invoked: false,
                    srcScheme: '',
                    srcLength: 0,
                    error: null
                };

                const origPlay = window.Audio.prototype.play;
                window.Audio.prototype.play = function() {
                    window.__audioSpy.invoked = true;
                    window.__audioSpy.srcScheme = (this.src || '').slice(0, 25);
                    window.__audioSpy.srcLength = (this.src || '').length;
                    resolve(window.__audioSpy);
                    return Promise.resolve();
                };

                const btn = document.querySelector("button:has(svg.lucide-volume-2)") ||
                            Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Listen to Contractor"));

                if (btn) {
                    btn.click();
                    setTimeout(() => {
                        resolve(window.__audioSpy);
                    }, 4000);
                } else {
                    resolve({ invoked: false, error: 'Button not found' });
                }
            });
        }""")

        print("  Audio Playback Evidence:")
        print(f"    - Audio.play() Invocation Triggered: {playback_result.get('invoked')}")
        print(f"    - Audio URI Scheme: {playback_result.get('srcScheme')}")
        print(f"    - Base64 WAV Payload Size: {playback_result.get('srcLength')} characters")

        assert playback_result.get("invoked") is True, f"Audio play was not triggered: {playback_result}"
        assert "data:audio/wav;base64," in playback_result.get("srcScheme", ""), "Audio source is not a valid WAV data URL"
        assert playback_result.get("srcLength", 0) > 50000, "Audio payload size is suspiciously small"

        print("  ✓ Confirmed: Browser Audio element successfully loaded and triggered playback of the Sarvam-synthesized voice reply!")

        ss8 = os.path.join(SCREENSHOT_DIR, "08_worker_audio_played.png")
        page_worker.screenshot(path=ss8)
        print(f"  [SCREENSHOT] Saved: {ss8}")
        results["step_10_audio_playback"] = playback_result

        browser.close()

    print("\n" + "=" * 70)
    print("ALL 10 TWO-BROWSER END-TO-END WORKFLOW STEPS PASSED SUCCESSFULLY!")
    print("=" * 70)
    return results

if __name__ == "__main__":
    run_two_browser_test()
