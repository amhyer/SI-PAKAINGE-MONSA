package id.makassar.monsalapor.ui.auth

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PrivacyTip
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import id.makassar.monsalapor.R

@Composable
internal fun PrivacyPolicyDialog(
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val policyUrl = stringResource(R.string.privacy_policy_url)

    AlertDialog(
        onDismissRequest = onDismiss,
        shape = RoundedCornerShape(24.dp),
        icon = {
            Icon(
                imageVector = Icons.Rounded.PrivacyTip,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(28.dp),
            )
        },
        title = {
            Text(
                text = stringResource(R.string.privacy_policy_title),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(
                modifier = Modifier
                    .heightIn(max = 360.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = stringResource(R.string.privacy_policy_intro),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                PrivacyPolicySection(
                    heading = stringResource(R.string.privacy_policy_sec_data_title),
                    body = stringResource(R.string.privacy_policy_sec_data_body),
                )
                PrivacyPolicySection(
                    heading = stringResource(R.string.privacy_policy_sec_perms_title),
                    body = stringResource(R.string.privacy_policy_sec_perms_body),
                )
                PrivacyPolicySection(
                    heading = stringResource(R.string.privacy_policy_sec_security_title),
                    body = stringResource(R.string.privacy_policy_sec_security_body),
                )
                PrivacyPolicySection(
                    heading = stringResource(R.string.privacy_policy_sec_deletion_title),
                    body = stringResource(R.string.privacy_policy_sec_deletion_body),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = onDismiss,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("privacy_policy_close_button"),
            ) {
                Text(stringResource(R.string.privacy_policy_close))
            }
        },
        dismissButton = {
            TextButton(
                onClick = {
                    runCatching {
                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(policyUrl))
                        context.startActivity(intent)
                    }
                },
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("privacy_policy_web_button"),
            ) {
                Text(stringResource(R.string.privacy_policy_open_web))
            }
        },
    )
}

@Composable
private fun PrivacyPolicySection(
    heading: String,
    body: String,
) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(
            text = heading,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary,
        )
        Text(
            text = body,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
