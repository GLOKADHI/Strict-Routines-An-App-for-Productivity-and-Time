package com.strictrecords.app

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider

/**
 * First-install, one-time owner registration.
 *
 * This activity never grants local admin console access. It only proves the
 * configured owner email with Firebase and claims the single server owner
 * record. All future administration happens in the web portal.
 */
class AdminOwnerRegistrationActivity : Activity() {

    companion object {
        const val REQUEST_CODE_GOOGLE_OWNER = 9417
        private const val FIREBASE_APP_NAME = "strictrecords-owner-registration"
        private const val PORTAL_URL = "https://strictrecords-admin.vercel.app"
    }

    private var auth: FirebaseAuth? = null
    private var googleClient: com.google.android.gms.auth.api.signin.GoogleSignInClient? = null
    private lateinit var emailInput: EditText
    private lateinit var passwordInput: EditText
    private lateinit var statusText: TextView
    private lateinit var googleButton: Button
    private lateinit var signInButton: Button
    private lateinit var createButton: Button
    private lateinit var verifyButton: Button
    private lateinit var resendButton: Button
    private lateinit var portalButton: Button
    private var registrationOpen = false
    private var ownerClaimed = false
    private var claimInProgress = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(7, 25, 17)
        window.navigationBarColor = Color.rgb(7, 25, 17)
        buildScreen()
        initializeFirebase()
        checkRegistrationStatus()
    }

    private fun buildScreen() {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.rgb(7, 25, 17))
            isFillViewport = true
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(22), dp(26), dp(22), dp(30))
        }

        root.addView(label("◆", 36f, Color.rgb(169, 221, 142), true).apply { gravity = Gravity.CENTER }, matchWrap())
        root.addView(label("STRICTRECORDS · ONE-TIME SETUP", 10f, Color.rgb(174, 207, 161), true).apply {
            letterSpacing = 0.12f
            gravity = Gravity.CENTER
            setPadding(0, dp(9), 0, dp(10))
        }, matchWrap())
        root.addView(label("Register the app owner", 25f, Color.WHITE, true).apply {
            gravity = Gravity.CENTER
        }, matchWrap())
        root.addView(label(
            "Verify the email or Google account that will own this StrictRecords installation. This registration can happen only once.",
            13f, Color.rgb(184, 202, 185), false
        ).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(18))
        }, matchWrap())

        val note = TextView(this).apply {
            text = "After successful registration, the APK's local admin console is hidden. Proof review, points, policies and administration continue in the secure web portal."
            textSize = 12f
            setTextColor(Color.rgb(220, 211, 166))
            setPadding(dp(14), dp(13), dp(14), dp(13))
            background = rounded(Color.rgb(48, 42, 27), Color.rgb(117, 96, 52), 12)
        }
        root.addView(note, matchWrap().apply { bottomMargin = dp(18) })

        statusText = label(
            "Checking whether the one-time owner registration is available…",
            12f, Color.rgb(185, 206, 186), false
        )
        statusText.setPadding(0, 0, 0, dp(16))
        root.addView(statusText, matchWrap())

        emailInput = EditText(this).apply {
            hint = "Owner email address"
            textSize = 15f
            setSingleLine(true)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            setTextColor(Color.WHITE)
            setHintTextColor(Color.rgb(119, 145, 124))
            setPadding(dp(14), dp(13), dp(14), dp(13))
            background = rounded(Color.rgb(10, 37, 25), Color.rgb(55, 91, 62), 12)
        }
        root.addView(emailInput, matchWrap().apply { bottomMargin = dp(10) })

        passwordInput = EditText(this).apply {
            hint = "Password (email account only)"
            textSize = 15f
            setSingleLine(true)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
            setTextColor(Color.WHITE)
            setHintTextColor(Color.rgb(119, 145, 124))
            setPadding(dp(14), dp(13), dp(14), dp(13))
            background = rounded(Color.rgb(10, 37, 25), Color.rgb(55, 91, 62), 12)
        }
        root.addView(passwordInput, matchWrap().apply { bottomMargin = dp(12) })

        googleButton = button("Continue with Google", true)
        root.addView(googleButton, matchWrap().apply { bottomMargin = dp(9) })
        googleButton.setOnClickListener { startGoogleSignIn() }

        signInButton = button("Sign in with email", false)
        root.addView(signInButton, matchWrap().apply { bottomMargin = dp(9) })
        signInButton.setOnClickListener { signInWithEmail() }

        createButton = button("Create email account", false)
        root.addView(createButton, matchWrap().apply { bottomMargin = dp(9) })
        createButton.setOnClickListener { createEmailAccount() }

        verifyButton = button("I've verified my email · Check again", true)
        root.addView(verifyButton, matchWrap().apply { bottomMargin = dp(9) })
        verifyButton.visibility = View.GONE
        verifyButton.setOnClickListener { reloadAndContinue() }

        resendButton = button("Resend verification email", false)
        root.addView(resendButton, matchWrap().apply { bottomMargin = dp(9) })
        resendButton.visibility = View.GONE
        resendButton.setOnClickListener { resendVerification() }

        portalButton = button("Open Admin Web Portal", true)
        root.addView(portalButton, matchWrap().apply { topMargin = dp(10) })
        portalButton.visibility = View.GONE
        portalButton.setOnClickListener { openPortal() }

        val cancel = TextView(this).apply {
            text = "Not now"
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(Color.rgb(151, 176, 153))
            setPadding(0, dp(22), 0, dp(8))
            setOnClickListener { finish() }
        }
        root.addView(cancel, matchWrap())

        scroll.addView(root)
        setContentView(scroll)
    }

    private fun initializeFirebase() {
        val apiKey = BuildConfig.STRICTRECORDS_FIREBASE_API_KEY.trim()
        val androidAppId = BuildConfig.STRICTRECORDS_FIREBASE_ANDROID_APP_ID.trim()
        val projectId = BuildConfig.STRICTRECORDS_FIREBASE_PROJECT_ID.trim()
        val senderId = BuildConfig.STRICTRECORDS_FIREBASE_SENDER_ID.trim()

        if (apiKey.isBlank() || androidAppId.isBlank() || projectId.isBlank()) {
            setStatus(
                "Firebase Android setup is incomplete. Register package com.strictrecords.app as an Android app in Firebase, then set STRICTRECORDS_FIREBASE_ANDROID_APP_ID and STRICTRECORDS_FIREBASE_API_KEY in the Android build configuration.",
                true
            )
            setAuthButtonsEnabled(false)
            return
        }

        try {
            val existing = FirebaseApp.getApps(this).firstOrNull { it.name == FIREBASE_APP_NAME }
            val app = existing ?: FirebaseApp.initializeApp(
                this,
                FirebaseOptions.Builder()
                    .setApiKey(apiKey)
                    .setApplicationId(androidAppId)
                    .setProjectId(projectId)
                    .setGcmSenderId(senderId)
                    .build(),
                FIREBASE_APP_NAME
            )
            auth = FirebaseAuth.getInstance(app)

            val webClientId = BuildConfig.STRICTRECORDS_GOOGLE_WEB_CLIENT_ID.trim()
            if (webClientId.isNotBlank()) {
                val options = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                    .requestIdToken(webClientId)
                    .requestEmail()
                    .build()
                googleClient = GoogleSignIn.getClient(this, options)
                googleButton.isEnabled = true
            } else {
                googleButton.isEnabled = false
                googleButton.text = "Google sign-in needs Web OAuth client ID"
            }

            auth?.currentUser?.let { current ->
                emailInput.setText(current.email.orEmpty())
                if (current.isEmailVerified) {
                    setStatus("A verified Firebase account is signed in. Checking owner registration…", false)
                    attemptOwnerClaim()
                } else {
                    showVerificationActions()
                    setStatus("The signed-in email is not verified yet. Open the Firebase verification email, then check again.", true)
                }
            }
        } catch (error: Exception) {
            setStatus("Could not initialize Firebase Authentication: " + (error.message ?: ""), true)
            setAuthButtonsEnabled(false)
        }
    }

    private fun checkRegistrationStatus() {
        AdminOwnerBootstrapManager.refreshStatus(this) { status ->
            if (isFinishing || isDestroyed) return@refreshStatus
            if (status.ownerRegistered) {
                ownerClaimed = AdminOwnerBootstrapManager.isOwnerRegisteredLocally(this)
                if (ownerClaimed) {
                    showOwnerComplete()
                } else {
                    setStatus(
                        "A StrictRecords app owner has already been registered. This installation cannot register a second owner. Use the Admin Web Portal.",
                        true
                    )
                    setAuthButtonsEnabled(false)
                    portalButton.visibility = View.VISIBLE
                }
                return@refreshStatus
            }

            registrationOpen = status.registrationOpen
            if (!status.setupConfigured) {
                setStatus(status.message, true)
                setAuthButtonsEnabled(false)
            } else if (status.registrationOpen) {
                setStatus(
                    "One-time registration is open. Sign in with the exact owner email configured by the project owner.",
                    false
                )
                setAuthButtonsEnabled(auth != null)
                if (auth?.currentUser?.isEmailVerified == true) {
                    attemptOwnerClaim()
                }
            } else {
                setStatus(status.message, true)
                setAuthButtonsEnabled(false)
            }
        }
    }

    private fun startGoogleSignIn() {
        if (!registrationOpen) {
            Toast.makeText(this, "Owner registration is not open.", Toast.LENGTH_LONG).show()
            return
        }
        val client = googleClient
        if (client == null) {
            setStatus(
                "Google sign-in is not configured for this Android app. Add the Web OAuth client ID and register the Android SHA-1/SHA-256 fingerprints in Firebase.",
                true
            )
            return
        }
        try {
            startActivityForResult(client.signInIntent, REQUEST_CODE_GOOGLE_OWNER)
        } catch (error: Exception) {
            setStatus("Could not open Google sign-in: " + (error.message ?: ""), true)
        }
    }

    private fun signInWithEmail() {
        val email = emailInput.text.toString().trim()
        val password = passwordInput.text.toString()
        if (email.isBlank() || password.isBlank()) {
            setStatus("Enter the owner email address and password.", true)
            return
        }
        val firebaseAuth = auth ?: run {
            setStatus("Firebase Android authentication is not configured for this APK.", true)
            return
        }
        setBusy(true, "Signing in to Firebase…")
        firebaseAuth.signInWithEmailAndPassword(email, password)
            .addOnSuccessListener {
                setBusy(false)
                handleAuthenticatedUser()
            }
            .addOnFailureListener { error ->
                setBusy(false)
                setStatus(firebaseError(error), true)
            }
    }

    private fun createEmailAccount() {
        val email = emailInput.text.toString().trim()
        val password = passwordInput.text.toString()
        if (email.isBlank() || password.length < 6) {
            setStatus("Enter the owner email and a password with at least 6 characters.", true)
            return
        }
        val firebaseAuth = auth ?: run {
            setStatus("Firebase Android authentication is not configured for this APK.", true)
            return
        }
        setBusy(true, "Creating Firebase account…")
        firebaseAuth.createUserWithEmailAndPassword(email, password)
            .addOnSuccessListener {
                val user = it.user
                if (user == null) {
                    setBusy(false)
                    setStatus("Firebase account was created, but the user session is unavailable. Sign in again.", true)
                    return@addOnSuccessListener
                }
                user.sendEmailVerification()
                    .addOnSuccessListener {
                        setBusy(false)
                        showVerificationActions()
                        setStatus(
                            "Verification email sent to " + (user.email ?: email) + ". Open the link, return to StrictRecords and tap “I've verified my email”.",
                            false
                        )
                    }
                    .addOnFailureListener { error ->
                        setBusy(false)
                        setStatus("Account created, but the verification email could not be sent: " + firebaseError(error), true)
                    }
            }
            .addOnFailureListener { error ->
                setBusy(false)
                setStatus(firebaseError(error), true)
            }
    }

    private fun resendVerification() {
        val user = auth?.currentUser ?: run {
            setStatus("Sign in to the owner account first.", true)
            return
        }
        setBusy(true, "Sending verification email…")
        user.sendEmailVerification()
            .addOnSuccessListener {
                setBusy(false)
                setStatus("Verification email sent. Check your inbox and spam folder.", false)
            }
            .addOnFailureListener { error ->
                setBusy(false)
                setStatus(firebaseError(error), true)
            }
    }

    private fun reloadAndContinue() {
        val user = auth?.currentUser ?: run {
            setStatus("Sign in to the owner account first.", true)
            return
        }
        setBusy(true, "Checking email verification…")
        user.reload()
            .addOnSuccessListener {
                setBusy(false)
                if (auth?.currentUser?.isEmailVerified == true) {
                    handleAuthenticatedUser()
                } else {
                    setStatus("Firebase still reports this email as unverified. Open the latest verification email and try again.", true)
                }
            }
            .addOnFailureListener { error ->
                setBusy(false)
                setStatus(firebaseError(error), true)
            }
    }

    private fun handleAuthenticatedUser() {
        val user = auth?.currentUser ?: return
        emailInput.setText(user.email.orEmpty())
        if (!user.isEmailVerified) {
            showVerificationActions()
            setStatus("Email verification is required before this account can become the app owner.", true)
            return
        }
        attemptOwnerClaim()
    }

    private fun attemptOwnerClaim() {
        val user = auth?.currentUser ?: return
        if (claimInProgress) return
        if (!user.isEmailVerified) {
            showVerificationActions()
            setStatus("Verify the Firebase email before confirming app ownership.", true)
            return
        }
        if (!registrationOpen) {
            setStatus("The server has not opened first-owner registration. Refresh the registration status.", true)
            checkRegistrationStatus()
            return
        }

        claimInProgress = true
        setBusy(true, "Confirming verified owner identity with StrictRecords…")
        user.getIdToken(true)
            .addOnSuccessListener { tokenResult ->
                val token = tokenResult.token
                if (token.isNullOrBlank()) {
                    setBusy(false)
                    setStatus("Firebase returned an empty identity token. Sign in again.", true)
                    return@addOnSuccessListener
                }
                AdminOwnerBootstrapManager.claimOwner(this, token) { result ->
                    setBusy(false)
                    claimInProgress = false
                    if (result.success) {
                        ownerClaimed = true
                        AdminOwnerBootstrapManager.markOwnerRegistered(this, result.ownerEmail.ifBlank { user.email.orEmpty() }, result.portalUrl)
                        showOwnerComplete(result.message)
                        setResult(Activity.RESULT_OK)
                    } else {
                        setStatus(result.message, true)
                    }
                }
            }
            .addOnFailureListener { error ->
                setBusy(false)
                claimInProgress = false
                setStatus(firebaseError(error), true)
            }
    }

    private fun showOwnerComplete(message: String = "App owner successfully registered.") {
        ownerClaimed = true
        emailInput.visibility = View.GONE
        passwordInput.visibility = View.GONE
        googleButton.visibility = View.GONE
        signInButton.visibility = View.GONE
        createButton.visibility = View.GONE
        verifyButton.visibility = View.GONE
        resendButton.visibility = View.GONE
        setStatus(
            message + "\n\nThe APK admin registration is now closed. Use the Admin Web Portal for proof review, points, settings and device controls.",
            false
        )
        portalButton.visibility = View.VISIBLE
        portalButton.text = "Open Admin Web Portal"
        portalButton.setOnClickListener {
            openPortal()
            setResult(Activity.RESULT_OK)
            finish()
        }
        createOrShowFinishButton()
    }

    private fun createOrShowFinishButton() {
        val root = findViewById<View>(android.R.id.content) as? android.view.ViewGroup ?: return
        val scroll = root.getChildAt(0) as? ScrollView ?: return
        val content = scroll.getChildAt(0) as? LinearLayout ?: return
        if (content.findViewWithTag<View>("owner_finish_button") != null) return
        val finishButton = button("Finish · Return to StrictRecords", false).apply {
            tag = "owner_finish_button"
            setOnClickListener {
                setResult(Activity.RESULT_OK)
                finish()
            }
        }
        content.addView(finishButton, matchWrap().apply { topMargin = dp(9) })
    }

    private fun showVerificationActions() {
        verifyButton.visibility = View.VISIBLE
        resendButton.visibility = View.VISIBLE
    }

    private fun setAuthButtonsEnabled(enabled: Boolean) {
        googleButton.isEnabled = enabled && googleClient != null
        signInButton.isEnabled = enabled
        createButton.isEnabled = enabled
        emailInput.isEnabled = enabled
        passwordInput.isEnabled = enabled
    }

    private fun setBusy(busy: Boolean, message: String) {
        setAuthButtonsEnabled(!busy && registrationOpen && auth != null)
        verifyButton.isEnabled = !busy
        resendButton.isEnabled = !busy
        if (busy) setStatus(message, false)
    }

    private fun setStatus(message: String, error: Boolean) {
        if (!::statusText.isInitialized) return
        statusText.text = message
        statusText.setTextColor(if (error) Color.rgb(244, 190, 160) else Color.rgb(184, 216, 168))
    }

    private fun firebaseError(error: Exception): String {
        val code = (error as? com.google.firebase.auth.FirebaseAuthException)?.errorCode.orEmpty()
        return when (code) {
            "ERROR_INVALID_EMAIL" -> "Enter a valid email address."
            "ERROR_WRONG_PASSWORD", "ERROR_INVALID_CREDENTIAL" -> "Email or password is incorrect."
            "ERROR_USER_NOT_FOUND" -> "No Firebase account exists for this email. Use Create email account if this is a new owner account."
            "ERROR_EMAIL_ALREADY_IN_USE" -> "This email already has a Firebase account. Use Sign in with email instead."
            "ERROR_WEAK_PASSWORD" -> "Choose a stronger password with at least 6 characters."
            "ERROR_OPERATION_NOT_ALLOWED" -> "Enable Email/Password in Firebase Authentication → Sign-in method."
            "ERROR_TOO_MANY_REQUESTS" -> "Firebase temporarily limited sign-in attempts. Try again later."
            else -> error.message ?: "Firebase authentication failed."
        }
    }

    private fun openPortal() {
        val target = AdminOwnerBootstrapManager.portalUrlLocally(this).ifBlank { PORTAL_URL }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target)))
        } catch (_: Exception) {
            Toast.makeText(this, "Could not open the Admin Web Portal.", Toast.LENGTH_LONG).show()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_CODE_GOOGLE_OWNER) return
        try {
            val task = GoogleSignIn.getSignedInAccountFromIntent(data)
            val account = task.getResult(ApiException::class.java)
            val idToken = account.idToken
            if (idToken.isNullOrBlank()) {
                setStatus("Google did not return an ID token. Check the OAuth Web Client ID and signing certificate configuration.", true)
                return
            }
            val credential = GoogleAuthProvider.getCredential(idToken, null)
            val firebaseAuth = auth ?: return
            setBusy(true, "Verifying Google account with Firebase…")
            firebaseAuth.signInWithCredential(credential)
                .addOnSuccessListener {
                    setBusy(false)
                    handleAuthenticatedUser()
                }
                .addOnFailureListener { error ->
                    setBusy(false)
                    setStatus(firebaseError(error), true)
                }
        } catch (error: ApiException) {
            setStatus("Google sign-in was cancelled or failed: " + error.statusCode + " · " + (error.message ?: ""), true)
        } catch (error: Exception) {
            setStatus("Google sign-in failed: " + (error.message ?: ""), true)
        }
    }

    private fun button(textValue: String, primary: Boolean): Button = Button(this).apply {
        text = textValue
        textSize = 13f
        isAllCaps = false
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(if (primary) Color.rgb(17, 42, 24) else Color.rgb(212, 231, 208))
        background = rounded(
            if (primary) Color.rgb(165, 215, 143) else Color.rgb(17, 47, 31),
            if (primary) Color.rgb(165, 215, 143) else Color.rgb(62, 99, 67),
            12
        )
        minHeight = dp(48)
        stateListAnimator = null
    }

    private fun label(textValue: String, size: Float, colour: Int, bold: Boolean): TextView =
        TextView(this).apply {
            text = textValue
            textSize = size
            setTextColor(colour)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setLineSpacing(dp(3).toFloat(), 1.08f)
        }

    private fun rounded(fill: Int, stroke: Int, radius: Int): GradientDrawable =
        GradientDrawable().apply {
            setColor(fill)
            cornerRadius = dp(radius).toFloat()
            setStroke(dp(1), stroke)
        }

    private fun matchWrap() = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    )

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density + 0.5f).toInt()
}
